import { ref } from 'vue';

/** The last copy's message on the Landscape tab, or null once it has faded. */
export const copiedMessage = ref<string | null>(null);

let timer: ReturnType<typeof setTimeout> | null = null;

/** How long the message stays, in ms. */
const SHOWN_FOR = 1800;

/**
 * Copy a figure to the clipboard, on a right-click, and say so.
 * @param event - The `contextmenu` event, whose menu is replaced.
 * @param value - The bare number, such as "1335".
 * @param label - What it is, such as "Tree loss, 2025, ha".
 */
export async function copyFigure(
  event: Event,
  value: string,
  label: string
): Promise<void> {
  event.preventDefault();
  let message = `Copied ${value} · ${label}`;
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    message = `Could not copy ${value}`;
  }
  copiedMessage.value = message;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    copiedMessage.value = null;
  }, SHOWN_FOR);
}
