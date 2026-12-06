import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Remove or hide dynamically injected Netlify preview drawers / "Powered by Netlify" watermarks outside #root
function stripNetlifyWatermarks() {
  const rootEl = document.getElementById('root');
  const selectors = [
    'netlify-drawer',
    'netlify-badge',
    '[id*="netlify" i]',
    '[class*="netlify" i]',
    '[data-netlify]',
    '[data-netlify-deploy-id]',
    'iframe[src*="netlify" i]',
    'a[href*="netlify.com" i]',
  ];

  const isInsideAppRoot = (node: Element) =>
    Boolean(rootEl && (node === rootEl || rootEl.contains(node)));

  const hideOrRemove = (el: Element) => {
    if (isInsideAppRoot(el)) return;
    if (el.tagName === 'HTML' || el.tagName === 'BODY' || el.tagName === 'HEAD') return;
    el.remove();
  };

  selectors.forEach((sel) => {
    try {
      document.querySelectorAll(sel).forEach(hideOrRemove);
    } catch {
      // Ignore selector syntax issues on older browsers
    }
  });

  // Also scan direct body/html children outside #root for "Powered by Netlify" text or shadow-root drawers
  const topContainers = [document.body, document.documentElement].filter(Boolean);
  for (const container of topContainers) {
    Array.from(container.children).forEach((child) => {
      if (isInsideAppRoot(child)) return;
      if (child.tagName === 'BODY' || child.tagName === 'HEAD' || child.tagName === 'SCRIPT' || child.tagName === 'STYLE' || child.tagName === 'LINK') {
        return;
      }
      const tag = child.tagName.toLowerCase();
      const id = (child.getAttribute('id') || '').toLowerCase();
      const cls = (child.getAttribute('class') || '').toLowerCase();
      const text = (child.textContent || '').toLowerCase();
      const shadowText = child.shadowRoot ? (child.shadowRoot.textContent || '').toLowerCase() : '';

      if (
        tag.includes('netlify') ||
        id.includes('netlify') ||
        cls.includes('netlify') ||
        text.includes('powered by netlify') ||
        shadowText.includes('powered by netlify') ||
        shadowText.includes('netlify')
      ) {
        hideOrRemove(child);
      }
    });
  }
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  stripNetlifyWatermarks();
  const observer = new MutationObserver(() => {
    stripNetlifyWatermarks();
  });
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
}

createRoot(document.getElementById('root')!).render(<App />);
