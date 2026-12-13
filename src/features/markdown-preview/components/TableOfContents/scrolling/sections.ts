import type { Heading } from "../types/heading";

export interface SectionTarget {
  id: Heading["id"];
  heading: Element;
  navigationItem: Element;
}

export function collectSections(
  content: Element,
  drawer: Element,
  headings: readonly Heading[],
): readonly SectionTarget[] {
  // reversed so the first element per id wins, matching fragment navigation
  const targets = new Map(
    Array.from(
      content.querySelectorAll("[id]"),
      (element) => [element.id, element] as const,
    ).reverse(),
  );

  const navigationItems = new Map(
    Array.from(drawer.querySelectorAll("[data-heading-id]"), (element) => [
      element.getAttribute("data-heading-id"),
      element,
    ]),
  );

  return headings.flatMap(({ id }) => {
    if (!id) return [];

    const heading = targets.get(id);
    const navigationItem = navigationItems.get(id);

    return heading && navigationItem ? [{ id, heading, navigationItem }] : [];
  });
}
