import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/constants/app_constants.dart';
import '../../core/providers/app_providers.dart';
import '../../core/router/app_router.dart';
import '../../services/geofence_service.dart';
import '../settings/location_consent.dart';

const Color _forest = Color(0xFF033300);
const Color _gold = Color(0xFFFFC800);

/// App-wide host for municipal / heritage arrival banners. It watches the live
/// geofence stream and turns consent on/off without blocking navigation.
class GeofenceAlertHost extends ConsumerStatefulWidget {
  final Widget child;

  const GeofenceAlertHost({super.key, required this.child});

  @override
  ConsumerState<GeofenceAlertHost> createState() => _GeofenceAlertHostState();
}

class _GeofenceAlertHostState extends ConsumerState<GeofenceAlertHost> {
  StreamSubscription<GeofenceEntry>? _subscription;
  Timer? _dismissTimer;
  GeofenceEntry? _entry;
  String? _errorMessage;
  bool _monitoring = false;

  /// Bumped on every emission (including repeated demo triggers for the same
  /// town) so the banner gets a fresh key and visibly re-appears.
  int _bannerVersion = 0;

  @override
  void initState() {
    super.initState();
    final geofence = ref.read(geofenceServiceProvider);
    _subscription = geofence.entryEvents.listen(_showBanner);
    if (ref.read(locationConsentProvider).alertsEnabled) {
      _monitoring = true;
      WidgetsBinding.instance.addPostFrameCallback(
        (_) => _startMonitoring(),
      );
    }
  }

  /// Starts monitoring and surfaces any actionable GPS/permission failure
  /// through a small banner instead of failing silently.
  Future<void> _startMonitoring() async {
    final geofence = ref.read(geofenceServiceProvider);
    try {
      await geofence.startMonitoring();
      if (!mounted) return;
      final message = geofence.lastError;
      if (message != null) {
        setState(() {
          _errorMessage = message;
          _monitoring = false;
        });
      } else if (_errorMessage != null) {
        setState(() => _errorMessage = null);
      }
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _errorMessage = 'Could not start location alerts. Please try again.';
        _monitoring = false;
      });
    }
  }

  @override
  void dispose() {
    _subscription?.cancel();
    _dismissTimer?.cancel();
    super.dispose();
  }

  void _showBanner(GeofenceEntry entry) {
    if (!mounted) return;
    _dismissTimer?.cancel();
    setState(() {
      _entry = entry;
      _bannerVersion++;
    });
    // Long enough to read the banner and tap an action button.
    _dismissTimer = Timer(const Duration(seconds: 20), () {
      if (mounted) setState(() => _entry = null);
    });
  }

  @override
  Widget build(BuildContext context) {
    ref.listen<bool>(
      locationConsentProvider.select((consent) => consent.alertsEnabled),
      (previous, enabled) {
        final geofence = ref.read(geofenceServiceProvider);
        if (enabled && !_monitoring) {
          _monitoring = true;
          _startMonitoring();
        } else if (!enabled && _monitoring) {
          _monitoring = false;
          geofence.stopMonitoring();
          if (mounted) {
            setState(() {
              _entry = null;
              _errorMessage = null;
            });
          }
        }
      },
    );

    return Stack(
      children: [
        Positioned.fill(child: widget.child),
        if (_entry != null)
          Positioned(
            top: 0,
            left: 0,
            right: 0,
            child: SafeArea(
              bottom: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(12, 10, 12, 0),
                child: AnimatedSwitcher(
                  duration: const Duration(milliseconds: 220),
                  switchInCurve: Curves.easeOutCubic,
                  child: _WelcomeBanner(
                    key: ValueKey<String>(
                      '${_entry!.enteredAt.microsecondsSinceEpoch}-$_bannerVersion',
                    ),
                    entry: _entry!,
                    onDismiss: () {
                      _dismissTimer?.cancel();
                      setState(() => _entry = null);
                    },
                  ),
                ),
              ),
            ),
          ),
        if (_errorMessage != null)
          Positioned(
            left: 0,
            right: 0,
            bottom: 0,
            child: SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(12, 0, 12, 10),
                child: Material(
                  color: _gold,
                  borderRadius: BorderRadius.circular(12),
                  elevation: 4,
                  child: Container(
                    padding: const EdgeInsets.fromLTRB(12, 10, 8, 10),
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: _forest, width: 1.2),
                    ),
                    child: Row(
                      children: [
                        const Icon(
                          Icons.location_off,
                          color: _forest,
                          size: 20,
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Text(
                            _errorMessage!,
                            style: const TextStyle(
                              color: _forest,
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ),
                        IconButton(
                          icon: const Icon(
                            Icons.close,
                            color: _forest,
                            size: 18,
                          ),
                          // No tooltip: this host lives above the Navigator.
                          padding: EdgeInsets.zero,
                          constraints: const BoxConstraints.tightFor(
                            width: 32,
                            height: 32,
                          ),
                          onPressed: () {
                            if (mounted) {
                              setState(() => _errorMessage = null);
                            }
                          },
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
      ],
    );
  }
}

class _WelcomeBanner extends StatelessWidget {
  final GeofenceEntry entry;
  final VoidCallback onDismiss;

  const _WelcomeBanner({
    super.key,
    required this.entry,
    required this.onDismiss,
  });

  @override
  Widget build(BuildContext context) {
    final poi = entry.isPoi;
    final title = poi
        ? 'Heritage site nearby: ${entry.poiName ?? 'TuklasRizal POI'}'
        : AppConstants.geofenceWelcomeAlertTitle.replaceAll(
            '{municipality}',
            entry.municipality.name,
          );
    final subtitle = poi
        ? '${entry.municipality.name}, Rizal · about '
              '${(entry.distanceMeters ?? 0).round()} m away. '
              'Check the POI entry for verified hours, fees and routes.'
        : (entry.municipality.description?.isNotEmpty ?? false)
        ? entry.municipality.description!
        : 'Discover verified events, heritage sites and local food in '
              '${entry.municipality.name}.';
    final office = entry.municipality.officeName;
    // Carries both the id and the display name, so the Explore and Directions
    // pages resolve the town whether they hold a live UUID or a seed slug.
    final townQuery =
        'municipality=${Uri.encodeComponent(entry.municipality.id)}'
        '&municipalityName=${Uri.encodeComponent(entry.municipality.name)}';

    return Material(
      color: _gold,
      borderRadius: BorderRadius.circular(16),
      elevation: 4,
      child: Container(
        padding: const EdgeInsets.fromLTRB(12, 10, 8, 10),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: _forest, width: 1.2),
        ),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              padding: const EdgeInsets.all(8),
              decoration: const BoxDecoration(
                color: _forest,
                shape: BoxShape.circle,
              ),
              child: Icon(
                poi ? Icons.account_balance : Icons.location_city,
                color: _gold,
                size: 18,
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    title,
                    style: const TextStyle(
                      color: _forest,
                      fontSize: 14,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 3),
                  Text(
                    subtitle,
                    style: const TextStyle(
                      color: _forest,
                      fontSize: 12,
                      height: 1.35,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'Tourism Coordinator: $office',
                    style: const TextStyle(
                      color: _forest,
                      fontSize: 10.5,
                      fontStyle: FontStyle.italic,
                    ),
                  ),
                  const SizedBox(height: 10),
                  // Boundary actions: town highlights, then point-to-point
                  // directions with the verified commuting notes.
                  Row(
                    children: [
                      Expanded(
                        child: SizedBox(
                          height: 44,
                          child: FilledButton.icon(
                            onPressed: () {
                              onDismiss();
                              appRouter.go('/explore?$townQuery');
                            },
                            icon: const Icon(Icons.travel_explore, size: 17),
                            label: const Text(
                              'Explore town',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                            style: FilledButton.styleFrom(
                              backgroundColor: _forest,
                              foregroundColor: _gold,
                              padding: const EdgeInsets.symmetric(
                                horizontal: 8,
                              ),
                              textStyle: const TextStyle(
                                fontSize: 11.5,
                                fontWeight: FontWeight.w800,
                              ),
                              shape: const StadiumBorder(),
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: SizedBox(
                          height: 44,
                          child: OutlinedButton.icon(
                            onPressed: () {
                              onDismiss();
                              appRouter.go('/directions?$townQuery');
                            },
                            icon: const Icon(Icons.directions, size: 17),
                            label: const Text(
                              'Directions',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                            style: OutlinedButton.styleFrom(
                              foregroundColor: _forest,
                              side: const BorderSide(
                                color: _forest,
                                width: 1.4,
                              ),
                              padding: const EdgeInsets.symmetric(
                                horizontal: 8,
                              ),
                              textStyle: const TextStyle(
                                fontSize: 11.5,
                                fontWeight: FontWeight.w800,
                              ),
                              shape: const StadiumBorder(),
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            IconButton(
              icon: const Icon(Icons.close, color: _forest, size: 18),
              // No tooltip here: this host lives above the Navigator, so a
              // Tooltip would look for an Overlay that does not exist yet.
              onPressed: onDismiss,
              padding: EdgeInsets.zero,
              constraints: const BoxConstraints.tightFor(width: 32, height: 32),
            ),
          ],
        ),
      ),
    );
  }
}
