// Mirrors `supabase/migrations/001_initial_schema.sql` conversation history (chat messages).

/// A verified Rizal event or place returned alongside an AI answer so the UI
/// can render actionable Follow / View Details cards.
enum ChatItemType { event, poi }

class ChatItem {
  final String id;
  final ChatItemType type;
  final String title;
  final String municipality;

  const ChatItem({
    required this.id,
    required this.type,
    required this.title,
    required this.municipality,
  });

  factory ChatItem.fromJson(Map<String, dynamic> json) {
    final rawType = json['type']?.toString().toLowerCase() ?? 'poi';
    return ChatItem(
      id: json['id']?.toString() ?? '',
      type: rawType == 'event' ? ChatItemType.event : ChatItemType.poi,
      title: json['title']?.toString() ?? json['name']?.toString() ?? '',
      municipality: json['municipality']?.toString() ?? 'Rizal',
    );
  }

  Map<String, dynamic> toJson() => <String, dynamic>{
    'id': id,
    'type': type == ChatItemType.event ? 'event' : 'poi',
    'title': title,
    'municipality': municipality,
  };

  bool get isValid => id.isNotEmpty && title.isNotEmpty;
}

/// One citation behind an answer: a verified database record, a guide section
/// or a tourism-office contact. Rendered as a small numbered badge under the
/// summary, so the visitor can see where a claim came from.
class ChatReference {
  final String label;
  final String? source;

  const ChatReference(this.label, {this.source});

  /// Accepts either a plain string ("Public events — Angono") or an object
  /// such as `{"label": "Daranak Falls", "source": "pois_logistics"}`.
  static ChatReference? fromJson(dynamic raw) {
    if (raw is String) {
      final text = raw.trim();
      return text.isEmpty ? null : ChatReference(text);
    }
    if (raw is Map) {
      final map = Map<String, dynamic>.from(raw);
      final label =
          (map['label'] ??
                  map['title'] ??
                  map['name'] ??
                  map['id'] ??
                  map['source'] ??
                  '')
              .toString()
              .trim();
      if (label.isEmpty) return null;
      final source = (map['source'] ?? map['section'] ?? map['type'] ?? '')
          .toString()
          .trim();
      return ChatReference(
        label,
        source: source.isEmpty || source == label ? null : source,
      );
    }
    return null;
  }

  String get display => source == null ? label : '$label · $source';

  Map<String, dynamic> toJson() => <String, dynamic>{
    'label': label,
    if (source != null) 'source': source,
  };
}

class ChatMessage {
  final String id;

  /// The answer body (the structured `summary`, or the plain reply text).
  final String text;
  final bool isUser;
  final String? municipality;
  final List<String>? sources;

  /// Structured answer extras. They are null/empty for plain-text replies.
  final String? intent;
  final String? summary;
  final String? details;
  final List<ChatReference> references;
  final List<String> warnings;
  final List<String> followUps;

  final DateTime createdAt;

  /// Verified events/places referenced by this answer.
  final List<ChatItem> items;

  /// True when this bubble reports a transport/offline error rather than an
  /// answer from the live Edge Function.
  final bool isError;

  ChatMessage({
    required this.id,
    required this.text,
    required this.isUser,
    this.municipality,
    this.sources,
    this.intent,
    this.summary,
    this.details,
    this.references = const <ChatReference>[],
    this.warnings = const <String>[],
    this.followUps = const <String>[],
    required this.createdAt,
    this.items = const <ChatItem>[],
    this.isError = false,
  });

  /// The answer the bubble should show: structured summary when present,
  /// otherwise the plain reply text.
  String get answer => summary ?? text;

  factory ChatMessage.fromJson(Map<String, dynamic> json) {
    return ChatMessage(
      id: json['id'] as String,
      text: json['text'] as String,
      isUser: json['is_user'] as bool? ?? false,
      municipality: json['municipality'] as String?,
      sources: (json['sources'] as List<dynamic>?)?.cast<String>(),
      intent: json['intent'] as String?,
      summary: json['summary'] as String?,
      details: json['details'] as String?,
      references: (json['references'] as List<dynamic>? ?? const [])
          .map(ChatReference.fromJson)
          .whereType<ChatReference>()
          .toList(),
      warnings: (json['warnings'] as List<dynamic>? ?? const [])
          .map((warning) => warning.toString())
          .toList(),
      followUps: (json['follow_ups'] as List<dynamic>? ?? const [])
          .map((followUp) => followUp.toString())
          .toList(),
      createdAt: DateTime.parse(json['created_at'] as String),
      items: (json['items'] as List<dynamic>? ?? const [])
          .whereType<Map>()
          .map((item) => ChatItem.fromJson(Map<String, dynamic>.from(item)))
          .where((item) => item.isValid)
          .toList(),
      isError: json['is_error'] as bool? ?? false,
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'text': text,
      'is_user': isUser,
      'municipality': municipality,
      'sources': sources,
      'intent': intent,
      'summary': summary,
      'details': details,
      'references': references.map((reference) => reference.toJson()).toList(),
      'warnings': warnings,
      'follow_ups': followUps,
      'items': items.map((item) => item.toJson()).toList(),
      'created_at': createdAt.toIso8601String(),
      'is_error': isError,
    };
  }
}
