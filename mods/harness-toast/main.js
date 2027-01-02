// Notifications for the harness layout: the shipped toast while the Herdr window is active,
// a desktop notification while you are somewhere else. Clicking either one goes to the agent.

import { View, div, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { props, closeOverlay, run, theme, exec, home, checking, window as appWindow } from "herdr";

const DOT = { error: "blocked", warning: "working", success: "done", info: "accent" };

// The app commands a click runs. Agents show in the layout's agent view, which a tab may be covering.
function clickSteps(action) {
  if (!action?.name) return [];
  const steps = [[action.name, action.args ?? {}]];
  if (action.name === "agent.focus") steps.unshift(["layout.select", { stack: "center-view", child: "agent-view" }]);
  return steps;
}

export default class HarnessToast extends View {
  init(_props, cx) {
    if (checking() || appWindow()?.active !== false) return;
    const p = props() ?? {};
    this.handedOver = true;
    cx.spawn(async (cx) => {
      try {
        // setsid: harnessctl waits for the click, long after this toast is gone.
        const r = await exec("setsid", ["-f", `${home()}/.local/share/herdr-harness/bin/harnessctl`, "desktop-notify",
          `--title=${p.title ?? "Herdr"}`, `--body=${p.body ?? ""}`, `--steps-json=${JSON.stringify(clickSteps(p.action))}`]);
        if (r.code !== 0) throw new Error(r.stderr);
        closeOverlay(p.overlay);
      } catch {
        this.handedOver = false; // Show it here instead.
        cx.notify();
      }
    });
  }

  render(cx) {
    const t = theme();
    const p = props() ?? {};
    if (this.handedOver) return div();
    const login = /^([a-z0-9][a-z0-9_.-]{0,31}) needs login; run hc machine login \1$/.exec(p.body ?? "");
    const command = login ? `hc machine login ${login[1]}` : null;
    const text = (value) => p.fitHeight
      ? div().child(value)
      : div().truncate().child(typeof value === "string" ? value.split("\n", 1)[0] : value);
    return h_flex()
      .id("toast")
      .when(p.fitHeight, (el) => el.w_full().min_h(70).flex_none().py(12))
      .when(!p.fitHeight, (el) => el.size_full())
      .px(18)
      .gap(12)
      .items_center()
      .bg(t.popover)
      .cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .on_click(() => {
        for (const [name, args] of clickSteps(p.action)) run(name, args);
        closeOverlay(p.overlay);
      })
      .child(p.icon ? image(p.icon).w(18).h(18).flex_none() : div().size(8).rounded(4).flex_none().bg(t[DOT[p.level] ?? "accent"]))
      .child(
        v_flex()
          .flex_1()
          .overflow_hidden()
          .child(text(login ? `${login[1]} needs a login: run` : p.title ?? "").font_semibold().text_size(13).text_color(t.foreground))
          .when(!login && Boolean(p.body), (el) => el.child(text(p.body).text_size(12).text_color(t.muted)))
          .when(Boolean(login), (el) => el.child(h_flex().gap(8).items_center()
            .child(div().flex_1().min_w(0).truncate().tooltip(command).text_size(12).text_color(t.muted).child(command))
            .child(div().id("toast-login-copy").flex_none().px(6).py(3).rounded(4).bg(t.raised)
              .text_size(12).text_color(t.foreground).cursor_pointer().hover(s => s.bg(t.hover))
              .on_click((_e, cx) => { cx.stop_propagation(); cx.write_to_clipboard(command); this.copied = true; cx.notify(); })
              .child(this.copied ? "Copied" : "Copy")))),
      );
  }
}
