/* Minimal progress stand-in so Inkscape SIOX can run without the desktop UI. */
#ifndef INK_TRACE_ASYNC_PROGRESS_H
#define INK_TRACE_ASYNC_PROGRESS_H

namespace Inkscape {
namespace Async {

template <typename... T>
class Progress {
public:
    void report_or_throw(double) {}
    void report(double) {}
    bool keepgoing() const { return true; }
    void throw_if_cancelled() const {}
};

} // namespace Async
} // namespace Inkscape

#endif
