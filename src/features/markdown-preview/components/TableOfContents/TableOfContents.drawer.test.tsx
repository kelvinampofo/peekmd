import { page, server, userEvent } from "vitest/browser";
import { render, type RenderResult } from "vitest-browser-react";

import "../../../../styles/system.css";

import { requireElement } from "../../test/dom";
import { Fixture, LongDocumentFixture } from "./test/fixtures";

function gestureTouchEvent(
  type: "touchstart" | "touchmove" | "touchend" | "touchcancel",
  x: number,
  y: number,
) {
  const event = new UIEvent(type, { bubbles: true, cancelable: true });
  const touch = { clientX: x, clientY: y };

  Object.defineProperty(event, "touches", {
    value: type === "touchend" || type === "touchcancel" ? [] : [touch],
  });
  Object.defineProperty(event, "changedTouches", { value: [touch] });

  return event;
}

function gesturePointerEvent(
  type: "pointerdown" | "pointermove" | "pointerup" | "pointercancel" | "lostpointercapture",
  x: number,
  y: number,
) {
  return new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    pointerId: 1,
    pointerType: "touch",
    isPrimary: true,
    button: 0,
    clientX: x,
    clientY: y,
  });
}

type Point = readonly [x: number, y: number];

function dragFrom(element: Element, [start, ...moves]: readonly [Point, ...Point[]]) {
  element.dispatchEvent(gesturePointerEvent("pointerdown", ...start));

  for (const move of moves) {
    element.dispatchEvent(gesturePointerEvent("pointermove", ...move));
  }
}

function backgroundAlpha(element: HTMLElement) {
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext("2d");

  if (!context) throw new Error("Canvas context unavailable");

  context.fillStyle = getComputedStyle(element).backgroundColor;
  context.fillRect(0, 0, 1, 1);

  const alpha = context.getImageData(0, 0, 1, 1).data[3];

  if (alpha === undefined) throw new Error("Canvas pixel has no alpha channel");

  return alpha;
}

function getTransitions(element: Element) {
  return element
    .getAnimations({ subtree: true })
    .filter((animation) => animation instanceof CSSTransition);
}

async function settle(element: Element) {
  await new Promise(requestAnimationFrame);
  await Promise.allSettled(getTransitions(element).map(({ finished }) => finished));
}

async function openPanel(screen: RenderResult) {
  await screen.getByRole("button", { name: "Open table of contents" }).click();
  const handle = screen.getByRole("button", { name: "Close table of contents" }).element();
  await settle(requireElement(handle.closest(".table-of-contents-drawer"), HTMLElement));

  return handle;
}

describe("TableOfContents drawer", () => {
  beforeEach(async () => {
    await page.viewport(390, 844);
    vi.spyOn(Element.prototype, "setPointerCapture").mockImplementation(() => {});
    vi.spyOn(Element.prototype, "hasPointerCapture").mockReturnValue(false);
  });

  it("focuses the compact drawer and restores the page after Escape", async () => {
    const screen = await render(
      <>
        <Fixture />
        <button type="button">Outside drawer</button>
        <div inert data-existing-inert="" />
      </>,
    );
    const article = requireElement(screen.getByRole("article").element(), HTMLElement);
    const outsideButton = requireElement(
      screen.getByRole("button", { name: "Outside drawer" }).element(),
      HTMLButtonElement,
    );
    const previouslyInert = requireElement(
      screen.container.querySelector("[data-existing-inert]"),
      HTMLElement,
    );
    const handle = await openPanel(screen);
    const dialog = requireElement(
      screen.getByRole("dialog", { name: "Table of contents" }).element(),
      HTMLElement,
    );

    expect(dialog.matches(":popover-open")).toBe(true);
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect(article.inert).toBe(true);
    expect(outsideButton.inert).toBe(true);
    await expect.element(handle).toHaveFocus();

    outsideButton.focus();
    await expect.element(handle).toHaveFocus();
    screen.getByRole("link", { name: "Details" }).element().focus();
    await userEvent.keyboard("{Escape}");

    await vi.waitFor(() => expect(dialog.hasAttribute("aria-modal")).toBe(false));
    expect(dialog.matches(":popover-open")).toBe(false);
    expect(dialog.hasAttribute("popover")).toBe(false);
    expect(article.inert).toBe(false);
    expect(outsideButton.inert).toBe(false);
    expect(previouslyInert.inert).toBe(true);
    await expect.element(handle).toHaveFocus();
  });

  it("keeps article links out of keyboard navigation while the compact drawer is open", async () => {
    const screen = await render(<Fixture />);
    const article = screen.getByRole("article").element();
    const articleLink = document.createElement("a");
    articleLink.href = "#details";
    articleLink.textContent = "Article details";
    article.append(articleLink);
    const handle = await openPanel(screen);
    const introduction = screen.getByRole("link", { name: "Introduction" });
    const details = screen.getByRole("link", { name: "Details", exact: true });
    const tab = async () => {
      if (server.browser === "webkit" && server.platform === "darwin") {
        await userEvent.keyboard("{Alt>}{Tab}{/Alt}");
      } else {
        await userEvent.tab();
      }
    };

    await tab();
    await expect.element(introduction).toHaveFocus();
    await tab();
    await expect.element(details).toHaveFocus();
    await tab();
    await expect.element(articleLink).not.toHaveFocus();
    expect(articleLink.closest("[inert]")).not.toBeNull();

    details.element().focus();
    await userEvent.keyboard("{Escape}");

    await expect.element(handle).toHaveFocus();
    articleLink.focus();
    await expect.element(articleLink).toHaveFocus();
  });

  it("releases the page when the compact drawer is removed", async () => {
    const screen = await render(<Fixture />);
    const article = requireElement(screen.getByRole("article").element(), HTMLElement);
    await openPanel(screen);
    expect(article.inert).toBe(true);

    await screen.rerender(<Fixture headings={[]} />);

    expect(article.inert).toBe(false);
    await expect.element(screen.getByRole("dialog")).not.toBeInTheDocument();
  });

  it("hides the focus ring after touch and shows it for keyboard use", async () => {
    const screen = await render(<Fixture />);
    const handle = screen.getByRole("button", { name: "Open table of contents" }).element();

    dragFrom(handle, [[16, 400]]);
    handle.dispatchEvent(gesturePointerEvent("pointerup", 16, 400));

    await expect.element(handle).toHaveAttribute("aria-expanded", "true");
    await expect.element(handle).toHaveFocus();
    expect(getComputedStyle(handle).boxShadow).toBe("none");
    expect(getComputedStyle(handle).outlineStyle).toBe("none");

    await userEvent.keyboard("{Escape}");

    const drawer = requireElement(handle.closest(".table-of-contents-drawer"), HTMLElement);
    await vi.waitFor(() => expect(drawer.hasAttribute("aria-modal")).toBe(false));
    await expect.element(handle).toHaveFocus();
    expect(getComputedStyle(handle).boxShadow).not.toBe("none");
  });

  it("releases the page when closing has no transition", async () => {
    const screen = await render(<Fixture />);
    const article = requireElement(screen.getByRole("article").element(), HTMLElement);
    const handle = await openPanel(screen);
    const drawer = requireElement(handle.closest(".table-of-contents-drawer"), HTMLElement);
    const surface = requireElement(drawer.querySelector(".table-of-contents-surface"), HTMLElement);
    surface.style.transition = "none";

    await userEvent.keyboard("{Escape}");

    await vi.waitFor(() => expect(drawer.hasAttribute("aria-modal")).toBe(false));
    expect(article.inert).toBe(false);
    await expect.element(handle).toHaveFocus();
  });

  it("opens with an accessible handle and closes after a regular navigation", async () => {
    const onNavigate = vi.fn();
    const screen = await render(<Fixture onNavigate={onNavigate} />);
    await expect
      .element(screen.getByRole("navigation", { name: "Table of contents", includeHidden: true }))
      .not.toBeVisible();

    await openPanel(screen);

    await expect
      .element(screen.getByRole("navigation", { name: "Table of contents" }))
      .toBeVisible();
    const drawer = requireElement(
      screen
        .getByRole("navigation", { name: "Table of contents" })
        .element()
        .closest(".table-of-contents-drawer"),
      HTMLElement,
    );

    expect(drawer.getBoundingClientRect().width).toBe(390);
    expect(drawer.getBoundingClientRect().height).toBeCloseTo(844, 1);
    await screen.getByRole("link", { name: "Details" }).click();

    await vi.waitFor(() => expect(onNavigate).toHaveBeenCalledWith("details"));
    await expect
      .element(screen.getByRole("button", { name: "Open table of contents" }))
      .toHaveAttribute("aria-expanded", "false");
  });

  it("keeps the glass and text appearance steady while the drawer returns off-screen", async () => {
    const screen = await render(<Fixture />);
    const article = requireElement(screen.getByRole("article").element(), HTMLElement);
    const handle = screen.getByRole("button", { name: "Open table of contents" }).element();
    const drawer = requireElement(handle.closest(".table-of-contents-drawer"), HTMLElement);
    const surface = requireElement(drawer.querySelector(".table-of-contents-surface"), HTMLElement);
    const content = requireElement(
      drawer.querySelector(".table-of-contents-drawer__content"),
      HTMLElement,
    );

    await screen.getByRole("button", { name: "Open table of contents" }).click();
    await vi.waitFor(() => expect(surface.getBoundingClientRect().left).toBeCloseTo(0));
    const openAlpha = backgroundAlpha(surface);
    expect(openAlpha).toBeGreaterThan(0);
    expect(openAlpha).toBeLessThan(255);
    expect(getComputedStyle(surface).backdropFilter).toContain("blur");
    await screen.getByRole("button", { name: "Close table of contents" }).click();

    await vi.waitFor(() => expect(surface.getAnimations().length).toBeGreaterThan(0));
    const animations = getTransitions(drawer);

    for (const animation of animations) {
      animation.pause();
      animation.currentTime = 150;
    }

    expect(getComputedStyle(content).visibility).toBe("visible");
    expect(article.inert).toBe(true);
    expect(surface.getBoundingClientRect().left).toBeGreaterThan(-390);
    expect(surface.getBoundingClientRect().left).toBeLessThan(0);
    expect(getComputedStyle(surface).opacity).toBe("1");
    expect(backgroundAlpha(surface)).toBe(openAlpha);
    expect(getComputedStyle(surface).backdropFilter).toContain("blur");

    for (const animation of animations) animation.finish();

    await vi.waitFor(() => expect(getComputedStyle(content).visibility).toBe("hidden"));
    await vi.waitFor(() => expect(article.inert).toBe(false));
    expect(backgroundAlpha(surface)).toBe(openAlpha);
    await expect.element(handle).toHaveAttribute("aria-expanded", "false");
  });

  it("finishes closing before following a heading link", async () => {
    const onNavigate = vi.fn();
    const screen = await render(<LongDocumentFixture onNavigate={onNavigate} />);
    const handle = await openPanel(screen);
    const drawer = requireElement(handle.closest(".table-of-contents-drawer"), HTMLElement);
    const scroller = screen.getByRole("region", { name: "Long document" }).element();

    drawer.addEventListener(
      "transitionrun",
      () => {
        for (const animation of getTransitions(drawer)) animation.pause();
      },
      { once: true },
    );

    await screen.getByRole("link", { name: "Section 2", exact: true }).click();

    expect(onNavigate).not.toHaveBeenCalled();
    expect(scroller.scrollTop).toBe(0);

    for (const animation of getTransitions(drawer)) animation.finish();

    await vi.waitFor(() => expect(onNavigate).toHaveBeenCalledWith("section-2"));
    await vi.waitFor(() => expect(scroller.scrollTop).toBeGreaterThan(0));
    await expect.element(handle).toHaveAttribute("aria-expanded", "false");
  });

  it("moves focus to the followed heading after keyboard navigation", async () => {
    const screen = await render(<Fixture />);
    await openPanel(screen);
    const heading = screen.getByRole("heading", { name: "Details" });

    screen.getByRole("link", { name: "Details" }).element().focus();
    await userEvent.keyboard("{Enter}");

    await expect.element(heading).toHaveFocus();
  });

  it("follows the pending heading when closing switches to the desktop layout", async () => {
    const onNavigate = vi.fn();
    const screen = await render(<Fixture onNavigate={onNavigate} />);
    const handle = await openPanel(screen);
    const drawer = requireElement(handle.closest(".table-of-contents-drawer"), HTMLElement);

    drawer.addEventListener(
      "transitionrun",
      () => {
        for (const animation of getTransitions(drawer)) animation.pause();
      },
      { once: true },
    );

    await screen.getByRole("link", { name: "Details" }).click();
    expect(onNavigate).not.toHaveBeenCalled();

    await page.viewport(1280, 800);

    await vi.waitFor(() => expect(onNavigate).toHaveBeenCalledExactlyOnceWith("details"));
  });

  it("cancels pending heading navigation when the drawer is reopened", async () => {
    const onNavigate = vi.fn();
    const screen = await render(<Fixture onNavigate={onNavigate} />);
    const handle = await openPanel(screen);
    const drawer = requireElement(handle.closest(".table-of-contents-drawer"), HTMLElement);

    drawer.addEventListener(
      "transitionrun",
      () => {
        for (const animation of getTransitions(drawer)) animation.pause();
      },
      { once: true },
    );

    await screen.getByRole("link", { name: "Details" }).click();
    await screen.getByRole("button", { name: "Open table of contents" }).click();
    await settle(drawer);

    expect(onNavigate).not.toHaveBeenCalled();
    await expect.element(handle).toHaveAttribute("aria-expanded", "true");
    expect(drawer.matches(":popover-open")).toBe(true);
    expect(drawer.getAttribute("aria-modal")).toBe("true");
  });

  it.each(["pointerup", "pointercancel"] as const)(
    "abandons an incomplete opening on %s and accepts a new gesture",
    async (eventType) => {
      const onNavigate = vi.fn();
      const screen = await render(<Fixture onNavigate={onNavigate} />);
      const handle = screen.getByRole("button", { name: "Open table of contents" }).element();

      dragFrom(handle, [
        [12, 400],
        [60, 400],
      ]);
      handle.dispatchEvent(gesturePointerEvent(eventType, 60, 400));

      await expect.element(handle).toHaveAttribute("aria-expanded", "false");
      expect(onNavigate).not.toHaveBeenCalled();

      dragFrom(handle, [
        [12, 400],
        [132, 400],
      ]);
      handle.dispatchEvent(gesturePointerEvent("pointerup", 132, 400));

      await expect.element(handle).toHaveAttribute("aria-expanded", "true");
      expect(onNavigate).not.toHaveBeenCalled();
    },
  );

  it("continues a handle drag into heading scrubbing and navigates on release", async () => {
    const onNavigate = vi.fn();
    const screen = await render(<LongDocumentFixture onNavigate={onNavigate} />);
    const scroller = screen.getByRole("region", { name: "Long document" }).element();
    const target = screen.getByRole("heading", { name: "Section 2", exact: true }).element();
    const handle = screen.getByRole("button", { name: "Open table of contents" }).element();

    dragFrom(handle, [
      [10, 400],
      [130, 420],
      [130, 452],
      [130, 484],
    ]);

    await expect
      .element(screen.getByRole("link", { name: "Section 2", exact: true }))
      .toHaveAttribute("data-active", "true");
    await vi.waitFor(() =>
      expect(target.getBoundingClientRect().top).toBeCloseTo(
        scroller.getBoundingClientRect().top,
        0,
      ),
    );

    handle.dispatchEvent(gesturePointerEvent("pointerup", 130, 484));

    expect(onNavigate).toHaveBeenCalledWith("section-2");
    await expect.element(handle).toHaveAttribute("aria-expanded", "false");
  });

  it("scrubs down and up from a fresh press on an open handle", async () => {
    const onNavigate = vi.fn();
    const screen = await render(<LongDocumentFixture onNavigate={onNavigate} />);
    const handle = await openPanel(screen);
    const scroller = screen.getByRole("region", { name: "Long document" }).element();
    const second = screen.getByRole("heading", { name: "Section 2", exact: true }).element();
    const first = screen.getByRole("heading", { name: "Section 1", exact: true }).element();

    dragFrom(handle, [
      [360, 400],
      [360, 464],
    ]);
    await vi.waitFor(() =>
      expect(second.getBoundingClientRect().top).toBeCloseTo(
        scroller.getBoundingClientRect().top,
        0,
      ),
    );

    handle.dispatchEvent(gesturePointerEvent("pointermove", 360, 432));
    await vi.waitFor(() =>
      expect(first.getBoundingClientRect().top).toBeCloseTo(
        scroller.getBoundingClientRect().top,
        0,
      ),
    );
    expect(onNavigate).not.toHaveBeenCalled();

    handle.dispatchEvent(gesturePointerEvent("pointerup", 360, 432));

    expect(onNavigate).toHaveBeenCalledWith("section-1");
    await expect.element(handle).toHaveAttribute("aria-expanded", "false");
  });

  it("abandons a scrub without navigating when pointer capture is lost", async () => {
    const onNavigate = vi.fn();
    const screen = await render(<Fixture onNavigate={onNavigate} />);
    const handle = screen.getByRole("button", { name: "Open table of contents" }).element();

    dragFrom(handle, [
      [10, 400],
      [130, 420],
      [130, 452],
    ]);
    await expect
      .element(screen.getByRole("link", { name: "Details" }))
      .toHaveAttribute("data-active", "true");

    handle.dispatchEvent(gesturePointerEvent("lostpointercapture", 130, 452));
    handle.dispatchEvent(gesturePointerEvent("pointerup", 130, 452));

    expect(onNavigate).not.toHaveBeenCalled();
    await expect.element(handle).toHaveAttribute("aria-expanded", "true");
  });

  it("opens when an opening drag is released past its threshold", async () => {
    const screen = await render(<Fixture />);
    const handle = screen.getByRole("button", { name: "Open table of contents" }).element();

    dragFrom(handle, [
      [12, 400],
      [112, 400],
    ]);
    handle.dispatchEvent(gesturePointerEvent("pointerup", 112, 400));

    await expect.element(handle).toHaveAttribute("aria-expanded", "true");
  });

  it.each([
    ["returns to its starting heading", 400, "pointerup"],
    ["is cancelled", 464, "pointercancel"],
  ] as const)("restores the reading position when a scrub %s", async (_, releaseY, releaseType) => {
    const onNavigate = vi.fn();
    const screen = await render(<LongDocumentFixture onNavigate={onNavigate} />);
    const scroller = screen.getByRole("region", { name: "Long document" }).element();
    const readingPosition = 1100;
    const handle = await openPanel(screen);

    scroller.scrollTop = readingPosition;
    await expect
      .element(screen.getByRole("link", { name: "Section 4", exact: true }))
      .toHaveAttribute("aria-current", "location");

    dragFrom(handle, [
      [360, 400],
      [360, 464],
    ]);
    await vi.waitFor(() => expect(scroller.scrollTop).not.toBeCloseTo(readingPosition, 0));

    handle.dispatchEvent(gesturePointerEvent("pointermove", 360, releaseY));
    handle.dispatchEvent(gesturePointerEvent(releaseType, 360, releaseY));

    await vi.waitFor(() => expect(scroller.scrollTop).toBeCloseTo(readingPosition, 0));
    expect(onNavigate).not.toHaveBeenCalled();
    await expect.element(handle).toHaveAttribute("aria-expanded", "true");
  });

  it("stays open when the opening gesture is released without vertical scrubbing", async () => {
    const screen = await render(<Fixture />);
    const handle = screen.getByRole("button", { name: "Open table of contents" }).element();

    dragFrom(handle, [
      [10, 400],
      [130, 420],
    ]);
    handle.dispatchEvent(gesturePointerEvent("pointerup", 130, 420));

    await expect.element(handle).toHaveAttribute("aria-expanded", "true");
  });

  it("closes when the viewport widens to the desktop layout", async () => {
    const screen = await render(<Fixture />);
    const article = requireElement(screen.getByRole("article").element(), HTMLElement);
    const handle = await openPanel(screen);
    const drawer = requireElement(handle.closest(".table-of-contents-drawer"), HTMLElement);
    const details = screen.getByRole("link", { name: "Details" });
    details.element().focus();

    await page.viewport(1280, 800);

    await expect.element(handle).toHaveAttribute("aria-expanded", "false");
    expect(article.inert).toBe(false);
    expect(drawer.hasAttribute("role")).toBe(false);
    expect(drawer.hasAttribute("popover")).toBe(false);
    await expect
      .element(screen.getByRole("navigation", { name: "Table of contents" }))
      .toBeVisible();
    await expect.element(details).toHaveFocus();
  });

  it("keeps the drawer open when tapping blank space inside the panel", async () => {
    const screen = await render(<Fixture />);

    await screen.getByRole("button", { name: "Open table of contents" }).click();
    const list = screen
      .getByRole("navigation", { name: "Table of contents" })
      .getByRole("list")
      .element();

    list.dispatchEvent(new MouseEvent("click", { bubbles: true }));

    await expect
      .element(screen.getByRole("button", { name: "Close table of contents" }))
      .toHaveAttribute("aria-expanded", "true");
  });

  it("keeps the table of contents open if the platform cancels after the threshold", async () => {
    const screen = await render(<Fixture />);

    const handle = screen.getByRole("button", { name: "Open table of contents" }).element();
    dragFrom(handle, [
      [180, 400],
      [300, 400],
    ]);
    handle.dispatchEvent(gesturePointerEvent("pointercancel", 300, 400));

    await expect
      .element(screen.getByRole("button", { name: "Close table of contents" }))
      .toHaveAttribute("aria-expanded", "true");
  });

  it("cancels native touch behaviour only on the handle", async () => {
    const screen = await render(<Fixture />);
    const handle = screen.getByRole("button", { name: "Open table of contents" }).element();
    const handleTouch = gestureTouchEvent("touchstart", 16, 400);
    const articleTouch = gestureTouchEvent("touchstart", 180, 400);

    handle.dispatchEvent(handleTouch);
    document.body.dispatchEvent(articleTouch);

    expect(handleTouch.defaultPrevented).toBe(true);
    expect(articleTouch.defaultPrevented).toBe(false);
    expect(getComputedStyle(handle).touchAction).toBe("none");
  });

  it("treats movement within the drag hysteresis distance as a tap and toggles once", async () => {
    const screen = await render(<Fixture />);
    const handle = screen.getByRole("button", { name: "Open table of contents" }).element();

    dragFrom(handle, [
      [16, 400],
      [18, 402],
    ]);
    handle.dispatchEvent(gesturePointerEvent("pointerup", 18, 402));
    handle.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }));

    await expect.element(handle).toHaveAttribute("aria-expanded", "true");
  });

  it("ignores the click after a drag but still accepts keyboard activation", async () => {
    const screen = await render(<Fixture />);
    const handle = screen.getByRole("button", { name: "Open table of contents" }).element();

    dragFrom(handle, [
      [16, 400],
      [136, 400],
    ]);
    handle.dispatchEvent(gesturePointerEvent("pointerup", 136, 400));
    const click = new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 });
    handle.dispatchEvent(click);

    expect(click.defaultPrevented).toBe(true);
    await expect.element(handle).toHaveAttribute("aria-expanded", "true");

    handle.focus();
    await userEvent.keyboard("{Enter}");
    await expect.element(handle).toHaveAttribute("aria-expanded", "false");
  });

  it("scrubs from the heading list and suppresses the click after release", async () => {
    const onNavigate = vi.fn();
    const screen = await render(<LongDocumentFixture onNavigate={onNavigate} />);
    await openPanel(screen);
    const navigation = screen.getByRole("navigation", { name: "Table of contents" }).element();
    const link = screen.getByRole("link", { name: "Section 1", exact: true }).element();
    const scroller = screen.getByRole("region", { name: "Long document" }).element();
    const second = screen.getByRole("heading", { name: "Section 2", exact: true }).element();
    const first = screen.getByRole("heading", { name: "Section 1", exact: true }).element();

    dragFrom(link, [
      [180, 300],
      [180, 364],
    ]);
    await vi.waitFor(() =>
      expect(second.getBoundingClientRect().top).toBeCloseTo(
        scroller.getBoundingClientRect().top,
        0,
      ),
    );
    link.dispatchEvent(gesturePointerEvent("lostpointercapture", 180, 364));
    navigation.dispatchEvent(gesturePointerEvent("pointermove", 180, 332));
    await vi.waitFor(() =>
      expect(first.getBoundingClientRect().top).toBeCloseTo(
        scroller.getBoundingClientRect().top,
        0,
      ),
    );
    expect(onNavigate).not.toHaveBeenCalled();
    expect(getComputedStyle(navigation).touchAction).toBe("pinch-zoom");
    const style = getComputedStyle(navigation);
    expect(
      style.getPropertyValue("user-select") || style.getPropertyValue("-webkit-user-select"),
    ).toBe("none");

    navigation.dispatchEvent(gesturePointerEvent("pointerup", 180, 332));
    const click = new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 });
    link.dispatchEvent(click);

    expect(click.defaultPrevented).toBe(true);
    expect(onNavigate).toHaveBeenCalledExactlyOnceWith("section-1");
    await expect
      .element(screen.getByRole("button", { name: "Open table of contents" }))
      .toHaveAttribute("aria-expanded", "false");
  });

  it("closes on a leftward handle swipe without navigating or reopening on click", async () => {
    const onNavigate = vi.fn();
    const screen = await render(<Fixture onNavigate={onNavigate} />);
    const closedLeft = screen
      .getByRole("button", { name: "Open table of contents" })
      .element()
      .getBoundingClientRect().left;
    const handle = await openPanel(screen);
    const openLeft = handle.getBoundingClientRect().left;
    const drawer = requireElement(handle.closest(".table-of-contents-drawer"), HTMLElement);
    const surface = requireElement(drawer.querySelector(".table-of-contents-surface"), HTMLElement);
    const stroke = requireElement(handle.querySelector("path"), SVGPathElement);
    const openRight = surface.getBoundingClientRect().right;
    const edgeInset = openRight - stroke.getBoundingClientRect().right;

    dragFrom(handle, [
      [360, 400],
      [260, 400],
    ]);
    await vi.waitFor(() =>
      expect(handle.getBoundingClientRect().left).toBeCloseTo(openLeft - 100, 0),
    );
    expect(surface.getBoundingClientRect().right).toBeCloseTo(openRight - 100, 0);
    expect(
      surface.getBoundingClientRect().right - stroke.getBoundingClientRect().right,
    ).toBeCloseTo(edgeInset, 0);
    const bend = stroke.getBoundingClientRect().width;
    expect(bend).toBeGreaterThan(0);

    handle.dispatchEvent(gesturePointerEvent("pointermove", 310, 400));
    await vi.waitFor(() => expect(stroke.getBoundingClientRect().width).toBeLessThan(bend));
    expect(surface.getBoundingClientRect().right).toBeCloseTo(openRight - 50, 0);

    handle.dispatchEvent(gesturePointerEvent("pointermove", 160, 400));
    handle.dispatchEvent(gesturePointerEvent("pointerup", 160, 400));
    handle.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }));

    await expect.element(handle).toHaveAttribute("aria-expanded", "false");
    await vi.waitFor(() => expect(handle.getBoundingClientRect().left).toBeCloseTo(closedLeft, 0));
    await settle(drawer);
    expect(stroke.getBoundingClientRect().width).toBeCloseTo(0);
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it.each(["pointerup", "pointercancel"] as const)(
    "restores the open position after a short closing drag on %s",
    async (endEvent) => {
      const screen = await render(<Fixture />);
      const handle = await openPanel(screen);
      const openLeft = handle.getBoundingClientRect().left;

      dragFrom(handle, [
        [360, 400],
        [330, 400],
      ]);
      handle.dispatchEvent(gesturePointerEvent(endEvent, 330, 400));

      await expect.element(handle).toHaveAttribute("aria-expanded", "true");
      await vi.waitFor(() => expect(handle.getBoundingClientRect().left).toBeCloseTo(openLeft, 0));
    },
  );
});
