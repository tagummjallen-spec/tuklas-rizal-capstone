import 'package:supabase_flutter/supabase_flutter.dart';

import '../core/constants/municipalities.dart';
import '../core/constants/categories.dart';

/// Human-readable labels for the UUID foreign keys stored on events and POIs.
///
/// Live rows carry `municipality_id` / `category_id` UUIDs, so cards that used
/// to print the raw id now resolve them through this table.
class LookupTables {
  final Map<String, String> municipalityNames;
  final Map<String, String> categoryNames;

  const LookupTables({
    this.municipalityNames = const {},
    this.categoryNames = const {},
  });

  static const LookupTables empty = LookupTables();

  String municipality(String? id) {
    if (id == null || id.isEmpty) return 'Rizal';
    final live = municipalityNames[id];
    if (live != null && live.isNotEmpty) return live;
    // Before the reference tables finish loading (or when a record points at a
    // seed id), still show a readable town instead of the raw key (UX-015).
    final seed = RizalMunicipalities.byId(id);
    if (seed != null) return seed.name;
    return _readable(id, fallback: 'Rizal');
  }

  String category(String? id) {
    if (id == null || id.isEmpty) return 'General';
    final live = categoryNames[id];
    if (live != null && live.isNotEmpty) return live;
    // UX-015: convert values such as `unique_food` into "Unique Food" while
    // preserving the identifier used for filtering.
    final seed = TourismCategories.byId(id);
    if (seed != null) return seed.name;
    return _readable(id, fallback: 'General');
  }

  static String _readable(String raw, {required String fallback}) {
    final words = raw.replaceAll(RegExp(r'[_-]+'), ' ').trim();
    if (words.isEmpty) return fallback;
    return words
        .split(' ')
        .map((w) => w.isEmpty ? w : w[0].toUpperCase() + w.substring(1))
        .join(' ');
  }
}

abstract class LookupService {
  Future<LookupTables> load();
}

class SupabaseLookupService implements LookupService {
  @override
  Future<LookupTables> load() async {
    final client = Supabase.instance.client;
    final tables = LookupTables(
      municipalityNames: <String, String>{},
      categoryNames: <String, String>{},
    );

    try {
      final municipalities = await client
          .from('municipalities')
          .select('id,name');
      for (final row in municipalities) {
        final id = row['id'] as String?;
        final name = row['name'] as String?;
        if (id != null && name != null) {
          tables.municipalityNames[id] = name;
        }
      }
    } catch (_) {
      // Reference data is non-critical for rendering a card.
    }

    try {
      final categories = await client.from('categories').select('id,name');
      for (final row in categories) {
        final id = row['id'] as String?;
        final name = row['name'] as String?;
        if (id != null && name != null) {
          tables.categoryNames[id] = name;
        }
      }
    } catch (_) {
      // Same as above.
    }

    return tables;
  }
}

class MockLookupService implements LookupService {
  @override
  Future<LookupTables> load() async {
    return LookupTables(
      municipalityNames: {
        for (final municipality in RizalMunicipalities.all)
          municipality.id: municipality.name,
      },
      categoryNames: {
        for (final category in TourismCategories.all)
          category.id: category.name,
      },
    );
  }
}
