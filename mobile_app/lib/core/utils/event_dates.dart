import '../../models/event_item.dart';

/// Event date classification in Philippine local time (UTC+8, no DST).
///
/// `events.start_date` / `events.end_date` are `timestamptz`, so they arrive
/// as UTC instants. Comparing them to the device clock misclassifies events
/// for anyone outside the Philippines and around midnight, so every
/// "is this event over?" decision goes through here (UX-013).
class EventDates {
  static const Duration manilaOffset = Duration(hours: 8);

  /// Current Philippine wall-clock time.
  static DateTime now() => DateTime.now().toUtc().add(manilaOffset);

  /// [value] expressed as Philippine wall-clock time.
  static DateTime inManila(DateTime value) => value.toUtc().add(manilaOffset);

  /// True once the event's end instant has passed.
  static bool hasEnded(EventItem event, {DateTime? at}) =>
      inManila(event.endDate).isBefore(at ?? now());

  /// True while the event is happening (its start instant is included).
  static bool isOngoing(EventItem event, {DateTime? at}) {
    final current = at ?? now();
    return !inManila(event.startDate).isAfter(current) &&
        !hasEnded(event, at: current);
  }

  /// Everything still showable: ongoing events first, then future events by
  /// start date. Concluded events are dropped entirely.
  static List<EventItem> active(List<EventItem> events, {DateTime? at}) {
    final current = at ?? now();
    final live = events.where((e) => !hasEnded(e, at: current)).toList();
    final ongoing = live.where((e) => isOngoing(e, at: current)).toList()
      ..sort((a, b) => a.startDate.compareTo(b.startDate));
    final future = live.where((e) => !isOngoing(e, at: current)).toList()
      ..sort((a, b) => a.startDate.compareTo(b.startDate));
    return [...ongoing, ...future];
  }

  /// Whether the event overlaps [month] in Philippine time. Multi-day events
  /// that straddle a month boundary count for both months.
  static bool overlapsMonth(EventItem event, DateTime month) {
    final start = inManila(event.startDate);
    final end = inManila(event.endDate);
    bool inMonth(DateTime value) =>
        value.year == month.year && value.month == month.month;
    if (inMonth(start) || inMonth(end)) return true;
    return start.isBefore(DateTime(month.year, month.month, 1)) &&
        end.isAfter(DateTime(month.year, month.month + 1, 0, 23, 59, 59));
  }
}
