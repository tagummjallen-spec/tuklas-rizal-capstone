import 'dart:async';
import 'dart:convert';

import 'package:supabase_flutter/supabase_flutter.dart';

import '../models/chat_message.dart';

/// A single grounded assistant answer with its data provenance.
///
/// The Edge Function answers in one of two shapes: a structured JSON object
/// (`intent`, `summary`, `details`, `references`, `warnings`, `follow_ups`,
/// `recommendations`) or the legacy plain-text `reply`. Both are normalised
/// into this class, so the UI never has to branch on the wire format.
class RagReply {
  final String summary;
  final String? intent;
  final String? details;
  final String? municipality;
  final List<String> sources;
  final List<ChatReference> references;
  final List<String> warnings;
  final List<String> followUps;
  final List<ChatItem> recommendations;

  /// Trip context carried forward to the next turn (`origin`, `destination`,
  /// `preferences`, ...). Empty when the answer supplied none.
  final Map<String, dynamic> context;

  const RagReply({
    required this.summary,
    this.intent,
    this.details,
    this.municipality,
    this.sources = const [],
    this.references = const [],
    this.warnings = const [],
    this.followUps = const [],
    this.recommendations = const [],
    this.context = const {},
  });
}

/// Contract for the live TuklasRizal AI Tour Guide.
///
/// Every answer is produced by the `rizal-ai-chat` Supabase Edge Function,
/// which retrieves approved events, POIs and tourism-office contacts from the
/// database before asking Groq (with Gemini fallback) to phrase the reply.
abstract class RagChatService {
  Stream<List<ChatMessage>> get messages;

  /// Sends [text] and, when present, scopes retrieval to [municipality].
  Future<void> sendMessage(String text, {String? municipality});

  Future<List<ChatMessage>> getHistory();
  Future<void> clearHistory();

  /// Last transport error, exposed so the UI can offer a friendly retry.
  String? get lastError;
}

/// Live implementation. There is no local knowledge base and no template
/// fallback: the Edge Function is the single source of answers.
class SupabaseRagChatService implements RagChatService {
  SupabaseRagChatService({SupabaseClient? client})
    : _client = client ?? Supabase.instance.client;

  final SupabaseClient _client;
  final List<ChatMessage> _messages = <ChatMessage>[];
  final StreamController<List<ChatMessage>> _controller =
      StreamController<List<ChatMessage>>.broadcast();

  String? _lastError;

  /// Conversation memory for the current chat: the trip's origin,
  /// destination and stated preferences survive from turn to turn so the
  /// visitor does not have to repeat them.
  final Map<String, dynamic> _context = <String, dynamic>{};

  /// QA/seed rows such as "Test 1" are never shown as recommendations, even if
  /// an older Edge Function deployment still returns them.
  static final RegExp _testRecordPattern = RegExp(
    r'\btest',
    caseSensitive: false,
  );

  static const Set<String> _structuredKeys = <String>{
    'intent',
    'summary',
    'details',
    'references',
    'warnings',
    'follow_ups',
    'followUps',
    'recommendations',
  };

  static const List<String> _contextKeys = <String>[
    'origin',
    'destination',
    'preferences',
    'trip_length',
    'travelers',
    'budget',
  ];

  @override
  String? get lastError => _lastError;

  @override
  Stream<List<ChatMessage>> get messages => _controller.stream;

  @override
  Future<List<ChatMessage>> getHistory() async =>
      List<ChatMessage>.unmodifiable(_messages);

  @override
  Future<void> clearHistory() async {
    _messages.clear();
    _context.clear();
    _lastError = null;
    _controller.add(const <ChatMessage>[]);
  }

  @override
  Future<void> sendMessage(String text, {String? municipality}) async {
    final prompt = text.trim();
    if (prompt.isEmpty) return;

    // Multi-turn context: previous user and assistant turns only.
    final history = _messages
        .where((message) => !message.isError)
        .map(
          (message) => <String, String>{
            'role': message.isUser ? 'user' : 'assistant',
            'text': message.text.length > 800
                ? message.text.substring(0, 800)
                : message.text,
          },
        )
        .toList();

    _messages.add(
      ChatMessage(
        id: 'msg-${DateTime.now().microsecondsSinceEpoch}',
        text: prompt,
        isUser: true,
        createdAt: DateTime.now(),
      ),
    );
    _publish();
    _lastError = null;

    try {
      final response = await _client.functions.invoke(
        'rizal-ai-chat',
        body: <String, dynamic>{
          'message': prompt,
          'history': history,
          if (municipality != null && municipality.trim().isNotEmpty)
            'municipality': municipality.trim(),
          if (_context.isNotEmpty)
            'context': Map<String, dynamic>.from(_context),
        },
      );

      final data = _asMap(response.data);
      if (data == null) {
        throw const FormatException('Empty response from AI Tour Guide');
      }
      if (response.status >= 400) {
        throw Exception(
          data['error']?.toString() ??
              'AI Tour Guide returned status ${response.status}',
        );
      }

      final reply = RagReplyParser.parse(data);
      if (reply == null) {
        throw const FormatException('AI Tour Guide returned no answer');
      }

      _rememberContext(reply.context);
      _rememberContext(_contextFrom(data));

      _messages.add(
        ChatMessage(
          id: 'msg-${DateTime.now().microsecondsSinceEpoch + 1}',
          text: reply.summary,
          summary: reply.summary,
          details: reply.details,
          intent: reply.intent,
          isUser: false,
          municipality: reply.municipality,
          sources: reply.sources.isEmpty ? null : reply.sources,
          references: reply.references,
          warnings: reply.warnings,
          followUps: reply.followUps,
          items: reply.recommendations,
          createdAt: DateTime.now(),
        ),
      );
    } catch (error) {
      _lastError = _friendlyError(error.toString());
      _messages.add(
        ChatMessage(
          id: 'msg-${DateTime.now().microsecondsSinceEpoch + 2}',
          text: _lastError!,
          isUser: false,
          isError: true,
          createdAt: DateTime.now(),
        ),
      );
    }
    _publish();
  }

  void _rememberContext(Map<String, dynamic> values) {
    for (final entry in values.entries) {
      final text = _contextValue(entry.value);
      if (text != null) _context[entry.key] = text;
    }
  }

  /// Trip facts the answer disclosed, either under `context` or at the top
  /// level of the payload.
  static Map<String, dynamic> _contextFrom(Map<String, dynamic> data) {
    final values = <String, dynamic>{};
    final sources = <dynamic>[
      data['context'],
      data,
      _structuredMap(data['reply']),
    ];
    for (final source in sources) {
      if (source is! Map) continue;
      for (final key in _contextKeys) {
        final value = source[key];
        if (value != null) values[key] = value;
      }
    }
    return values;
  }

  void _publish() => _controller.add(List<ChatMessage>.unmodifiable(_messages));

  static Map<String, dynamic>? _asMap(dynamic raw) {
    if (raw is Map) return Map<String, dynamic>.from(raw);
    if (raw is String && raw.trim().isNotEmpty) return _decodeMap(raw);
    return null;
  }

  static Map<String, dynamic>? _decodeMap(String raw) {
    final text = raw.trim();
    if (!text.startsWith('{')) return null;
    try {
      final decoded = jsonDecode(text);
      if (decoded is Map) return Map<String, dynamic>.from(decoded);
    } on FormatException {
      return null;
    }
    return null;
  }

  /// The Edge Function may nest the structured answer inside `reply` (a JSON
  /// string) or return it as the payload itself. When neither carries the
  /// structured keys we fall back to plain prose.
  static Map<String, dynamic>? _structuredMap(dynamic raw) {
    final map = _asMap(raw);
    if (map == null) return null;
    if (map.keys.any(_structuredKeys.contains)) return map;
    return null;
  }

  static String? _stringValue(dynamic raw) =>
      raw is String && raw.trim().isNotEmpty ? raw.trim() : null;

  /// A plain-text answer, never a raw JSON blob.
  static String? _plainText(dynamic raw) {
    final text = _stringValue(raw);
    if (text == null) return null;
    if (text.startsWith('{') || text.startsWith('[')) return null;
    return text;
  }

  static String? _contextValue(dynamic raw) {
    if (raw is String) {
      final text = raw.trim();
      return text.isEmpty ? null : text;
    }
    if (raw is List) {
      final parts = raw.map(_contextValue).whereType<String>().toList();
      return parts.isEmpty ? null : parts.join(', ');
    }
    if (raw is Map) {
      final map = Map<String, dynamic>.from(raw);
      return _contextValue(
        map['name'] ?? map['label'] ?? map['title'] ?? map['value'],
      );
    }
    if (raw is num || raw is bool) return raw.toString();
    return null;
  }

  static List<dynamic> _listValue(dynamic raw) =>
      raw is List ? raw : const <dynamic>[];

  static List<String> _stringList(dynamic raw) {
    final values = <String>[];
    void add(dynamic value) {
      final text = _contextValue(value);
      if (text != null && !values.contains(text)) values.add(text);
    }

    if (raw is String) {
      add(raw);
    } else {
      for (final item in _listValue(raw)) {
        add(item);
      }
    }
    return values;
  }

  static List<ChatReference> _references(dynamic raw) {
    final references = <ChatReference>[];
    for (final item in _listValue(raw)) {
      final reference = ChatReference.fromJson(item);
      if (reference == null) continue;
      if (references.any((existing) => existing.display == reference.display)) {
        continue;
      }
      references.add(reference);
    }
    return references;
  }

  static List<ChatItem> _items(dynamic raw) {
    final items = <ChatItem>[];
    for (final item in _listValue(raw)) {
      if (item is! Map) continue;
      final parsed = ChatItem.fromJson(Map<String, dynamic>.from(item));
      if (!parsed.isValid || _testRecordPattern.hasMatch(parsed.title)) {
        continue;
      }
      final key = '${parsed.type}:${parsed.id}';
      if (items.any((existing) => '${existing.type}:${existing.id}' == key)) {
        continue;
      }
      items.add(parsed);
    }
    return items;
  }

  static String? _friendlyError(String raw) {
    final value = raw.toLowerCase();
    if (value.contains('socketexception') ||
        value.contains('failed host lookup') ||
        value.contains('network') ||
        value.contains('offline') ||
        value.contains('connection')) {
      return 'You appear to be offline. Check your connection and retry. The '
          'AI Tour Guide needs internet access to verify Rizal records.';
    }
    if (value.contains('not found') || value.contains('404')) {
      return 'The AI Tour Guide service is not deployed yet. Ask your '
          'TuklasRizal administrator to deploy the rizal-ai-chat Edge Function.';
    }
    return 'I could not reach the TuklasRizal guide just now. Your question '
        'was not lost — please tap retry or send it again in a moment.';
  }
}

/// Normalises the `rizal-ai-chat` response into a [RagReply].
///
/// Structured payloads are preferred; plain-text replies still work, so the
/// app keeps answering if an older Edge Function deployment is live.
class RagReplyParser {
  const RagReplyParser._();

  static RagReply? parse(Map<String, dynamic> data) {
    final structured = SupabaseRagChatService._structuredMap(data);
    final summary =
        _string(structured?['summary']) ??
        _string(data['summary']) ??
        SupabaseRagChatService._plainText(data['reply']) ??
        SupabaseRagChatService._plainText(data['answer']) ??
        SupabaseRagChatService._plainText(data['text']);
    if (summary == null || summary.isEmpty) return null;

    final recommendations = SupabaseRagChatService._items(
      structured?['recommendations'] ??
          data['recommendations'] ??
          structured?['items'] ??
          data['items'],
    );

    return RagReply(
      summary: summary,
      intent: _string(structured?['intent']) ?? _string(data['intent']),
      details: _details(structured?['details'] ?? data['details']),
      municipality: _string(
        data['municipality'] ?? structured?['municipality'],
      ),
      sources: SupabaseRagChatService._stringList(data['sources']),
      references: SupabaseRagChatService._references(
        structured?['references'] ?? data['references'],
      ),
      warnings: SupabaseRagChatService._stringList(
        structured?['warnings'] ?? data['warnings'],
      ),
      followUps: SupabaseRagChatService._stringList(
        structured?['follow_ups'] ??
            structured?['followUps'] ??
            data['follow_ups'] ??
            data['followUps'],
      ),
      recommendations: recommendations,
      context: SupabaseRagChatService._contextFrom(data),
    );
  }

  static String? _string(dynamic raw) =>
      SupabaseRagChatService._stringValue(raw);

  /// `details` may arrive as a string, a list of paragraphs or a list of
  /// `{title, body}` sections; all are flattened into readable blocks.
  static String? _details(dynamic raw) {
    if (raw is String) {
      final text = raw.trim();
      return text.isEmpty ? null : text;
    }
    if (raw is List) {
      final parts = <String>[];
      for (final item in raw) {
        final part = _details(item);
        if (part != null) parts.add(part);
      }
      return parts.isEmpty ? null : parts.join('\n\n');
    }
    if (raw is Map) {
      final map = Map<String, dynamic>.from(raw);
      final title = _string(map['title'] ?? map['label'] ?? map['heading']);
      final body = _details(map['body'] ?? map['text'] ?? map['content']);
      if (title == null) return body;
      if (body == null) return title;
      return '$title\n$body';
    }
    return null;
  }
}
