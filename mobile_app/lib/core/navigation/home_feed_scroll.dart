import 'package:flutter/widgets.dart';

/// Shared scroll target for the Home feed (UX-019).
///
/// The shell owns the Android back button, but only `HomePage` owns the
/// `ScrollController` for its feed. Home registers that controller here so the
/// shell can ask "is the feed scrolled down?" and "scroll it back to the top?"
/// without lifting Home's state into the router.
class HomeFeedScrollController extends ChangeNotifier {
  ScrollController? _controller;

  void attach(ScrollController controller) {
    if (identical(_controller, controller)) return;
    _controller?.removeListener(notifyListeners);
    _controller = controller;
    _controller!.addListener(notifyListeners);
    notifyListeners();
  }

  void detach(ScrollController controller) {
    if (!identical(_controller, controller)) return;
    _controller!.removeListener(notifyListeners);
    _controller = null;
    notifyListeners();
  }

  /// Whether the Home feed is currently scrolled away from the top.
  bool get isScrolledDown {
    final controller = _controller;
    if (controller == null || !controller.hasClients) return false;
    return controller.offset > 1;
  }

  /// Smoothly returns the feed to the top. Resolves immediately when Home is
  /// not mounted or already at the top.
  Future<void> scrollToTop() async {
    final controller = _controller;
    if (controller == null || !controller.hasClients) return;
    if (controller.offset <= 0) return;
    await controller.animateTo(
      0,
      duration: const Duration(milliseconds: 320),
      curve: Curves.easeOutCubic,
    );
  }
}

/// App-wide handle shared by `HomePage` and the bottom-navigation shell.
final HomeFeedScrollController homeFeedScrollController =
    HomeFeedScrollController();
