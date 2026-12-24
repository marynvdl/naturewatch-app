import { ref } from 'vue';

/** The last copy's message on the Landscape tab, or null once it has faded. */
export const copiedMessage = ref<string | null>(null);

let timer: ReturnType<typeof setTimeout> | null = null;

/** How long the message stays, in ms. */
const SHOWN_FOR = 1800;

/**
 * Copy through a hidden text box, for a page the Clipboard API refuses, such
 * as one inside an editor's preview.
 */
function copyBySelection(value: string): boolean {
  const box = document.createElement('textarea');
  box.value = value;
  box.setAttribute('readonly', '');
  box.style.position = 'fixed';
  box.style.opacity = '0';
  document.body.appendChild(box);
  box.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    box.remove();
  }
}

/**
 * Copy a figure to the clipboard, from the Copy item of its right-click menu,
 * and say so.
 * @param value - The bare number, such as "1335".
 */
export async function copyFigure(value: string): Promise<void> {
  let copied: boolean;
  try {
    await navigator.clipboard.writeText(value);
    copied = true;
  } catch {
    copied = copyBySelection(value);
  }
  copiedMessage.value = copied ? `Copied ${value}` : `Could not copy ${value}`;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    copiedMessage.value = null;
  }, SHOWN_FOR);
}
