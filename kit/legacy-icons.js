// lab-kit · legacy-icons.js
// Crisp 24×24 inline SVGs replacing Google Material Symbols in legacy labs (zero external requests, zero font subsets).
// Upgrades <span class="ms">icon_name</span> on load and observes dynamic textContent / innerHTML changes.

export const LEGACY_ICONS = {
  add: '<path d="M12 5v14M5 12h14"/>',
  add_a_photo: '<path d="M3 8h4l2-2h6l2 2h4v11H3z"/><circle cx="12" cy="13.5" r="3.5"/><path d="M18 3v4M16 5h4"/>',
  ads_click: '<circle cx="10" cy="10" r="6"/><circle cx="10" cy="10" r="2.5"/><path d="M13 13l7 3-3 1.5L15.5 21z"/>',
  architecture: '<path d="M12 3v3M7 20l5-14 5 14M6 14a8 8 0 0 0 12 0"/>',
  arrow_back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  arrow_downward: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  arrow_right_alt: '<path d="M4 12h15M14 7l5 5-5 5"/>',
  arrow_upward: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  aspect_ratio: '<rect x="3" y="5" width="18" height="14"/><path d="M7 12V9h3M17 12v3h-3"/>',
  auto_awesome: '<path d="M10 3l1.8 5.2L17 10l-5.2 1.8L10 17l-1.8-5.2L3 10l5.2-1.8z"/><path d="M18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9z"/>',
  auto_fix_high: '<path d="M4 20L16 8l-2-2L2 18zM15 4v3M13.5 5.5h3M19 9v3M17.5 10.5h3"/>',
  backspace: '<path d="M9 6h12v12H9l-6-6zM12.5 9.5l5 5M17.5 9.5l-5 5"/>',
  bar_chart: '<path d="M4 20V12h4v8M10 20V6h4v14M16 20v-9h4v9"/>',
  casino: '<rect x="4" y="4" width="16" height="16"/><circle class="f" cx="8.5" cy="8.5" r="1.4"/><circle class="f" cx="15.5" cy="8.5" r="1.4"/><circle class="f" cx="12" cy="12" r="1.4"/><circle class="f" cx="8.5" cy="15.5" r="1.4"/><circle class="f" cx="15.5" cy="15.5" r="1.4"/>',
  center_focus_strong: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><circle cx="12" cy="12" r="3.5"/>',
  check: '<path d="M4.5 12.5l5 5L19.5 6.5"/>',
  chevron_left: '<path d="M15 6l-6 6 6 6"/>',
  chevron_right: '<path d="M9 6l6 6-6 6"/>',
  circle: '<circle cx="12" cy="12" r="8"/>',
  close: '<path d="M5 5l14 14M19 5L5 19"/>',
  compare_arrows: '<path d="M4 9h12M12 5l4 4-4 4M20 15H8M12 11l-4 4 4 4"/>',
  construction: '<path d="M14.5 5.5l4 4-9.5 9.5-4-4zM6 5l4 4M15 14l4 4"/>',
  content_copy: '<rect x="8" y="8" width="12" height="12"/><path d="M5 15H4V4h11v1"/>',
  contrast: '<circle cx="12" cy="12" r="8.5"/><path class="f" d="M12 3.5a8.5 8.5 0 0 1 0 17z"/>',
  crop_free: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  crop_rotate: '<path d="M7 7v10h10M17 14V7h-7"/><path d="M4 10a8 8 0 0 1 8-7M20 14a8 8 0 0 1-8 7"/>',
  dark_mode: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>',
  delete: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
  delete_sweep: '<path d="M3 7h11M6 7V4h5v3M4.5 7l.8 13h6.4l.8-13M15 10h6M15 14h5M15 18h3"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
  drag_handle: '<path d="M4 9h16M4 15h16"/>',
  draw: '<path d="M4 20l1-5L16 4l4 4L9 19zM13 7l4 4"/>',
  first_page: '<path d="M6 6v12M18 6l-6 6 6 6"/>',
  fit_screen: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><rect x="8" y="8" width="8" height="8"/>',
  flag: '<path d="M6 21V4h11l-2.5 4.5L17 13H6"/>',
  flip: '<path d="M12 3v18M8 6H4v12h4M16 6h4v12h-4"/>',
  folder_open: '<path d="M3 6h6l2 2h10v3H6l-3 8zm3 5h15l-2.5 8H3"/>',
  folder_special: '<path d="M3 5h7l2 2h9v12H3z"/><path class="f" d="M12 10l1 2.2 2.4.3-1.8 1.6.5 2.4L12 15.3 9.9 16.5l.5-2.4-1.8-1.6 2.4-.3z"/>',
  function: '<path d="M8 20c2 0 3-2 3.5-8S13 4 15.5 4c1 0 1.5.5 1.5.5M7 11h9"/>',
  help: '<rect x="3" y="3" width="18" height="18"/><path d="M9 9.5a3 3 0 1 1 4 2.8c-.7.3-1 .8-1 1.5V15"/><rect class="f" x="10.75" y="16.5" width="2.5" height="2.5"/>',
  history: '<path d="M4 4v5h5M4.8 9a8 8 0 1 1-.3 6"/><path d="M12 8v4.5l3 2"/>',
  image: '<rect x="3" y="4" width="18" height="16"/><path d="M3 17l5-5 4 4 3-3 6 6"/><rect class="f" x="14" y="7" width="3" height="3"/>',
  last_page: '<path d="M18 6v12M6 6l6 6-6 6"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5zM3 13l9 5 9-5M3 17l9 5 9-5"/>',
  lens_blur: '<circle cx="12" cy="12" r="4"/><circle class="f" cx="12" cy="4" r="1.4"/><circle class="f" cx="12" cy="20" r="1.4"/><circle class="f" cx="4" cy="12" r="1.4"/><circle class="f" cx="20" cy="12" r="1.4"/><circle class="f" cx="6.3" cy="6.3" r="1.2"/><circle class="f" cx="17.7" cy="6.3" r="1.2"/><circle class="f" cx="6.3" cy="17.7" r="1.2"/><circle class="f" cx="17.7" cy="17.7" r="1.2"/>',
  light_mode: '<rect x="8" y="8" width="8" height="8"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  lightbulb: '<path d="M9 18h6M10 21h4M9 14.5C7.2 13.3 6.5 11.4 6.5 9.5a5.5 5.5 0 0 1 11 0c0 1.9-.7 3.8-2.5 5V16H9z"/>',
  link: '<path d="M10 14l4-4M9 7l2-2a4 4 0 0 1 6 6l-2 2M15 17l-2 2a4 4 0 0 1-6-6l2-2"/>',
  movie: '<rect x="3" y="5" width="18" height="14"/><path d="M3 10h18M8 5l-2 5M14 5l-2 5M20 5l-2 5"/>',
  my_location: '<circle cx="12" cy="12" r="6"/><circle class="f" cx="12" cy="12" r="2.2"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  north: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  pan_tool: '<path d="M7 13V6a1.2 1.2 0 0 1 2.4 0v5M9.4 11V4.5a1.2 1.2 0 0 1 2.4 0V11M11.8 11V5a1.2 1.2 0 0 1 2.4 0v6M14.2 11V7a1.2 1.2 0 0 1 2.4 0v8c0 3-2 5-5 5H10c-2.5 0-4.5-2-5.5-4.5L3 12.5a1.2 1.2 0 0 1 2-.9L7 13"/>',
  pause: '<path class="f" d="M6 4h4v16H6zM14 4h4v16h-4z"/>',
  percent: '<path d="M19 5L5 19"/><circle cx="7.5" cy="7.5" r="2.5"/><circle cx="16.5" cy="16.5" r="2.5"/>',
  photo_camera: '<path d="M3 7h4l2-2h6l2 2h4v12H3z"/><circle cx="12" cy="13" r="3.5"/>',
  play_arrow: '<path class="f" d="M7 4l13 8-13 8z"/>',
  public: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a13 13 0 0 1 0 18M12 3a13 13 0 0 0 0 18"/>',
  radar: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><path d="M12 12l6-6"/><circle class="f" cx="12" cy="12" r="1.5"/>',
  redo: '<path d="M20 7v6h-6M19 13a7.5 7.5 0 1 0-2 5.5"/>',
  remove: '<path d="M5 12h14"/>',
  replay: '<path d="M5 5v5h5M5.5 10a7.5 7.5 0 1 1 1.5 6"/>',
  restart_alt: '<path d="M4 4v6h6M5 10a8 8 0 1 1 2 6"/>',
  rocket: '<path d="M12 3c3 3 4 7 4 11H8c0-4 1-8 4-11zM8 14l-3 3v2h4M16 14l3 3v2h-4M10 18l2 3 2-3"/><circle class="f" cx="12" cy="9.5" r="1.4"/>',
  rocket_launch: '<path d="M14 4c3 0 6 0 6 0s0 3-1 6l-6 6-5-5 6-6c0-1 0-1 0-1zM9 11l-4 1-1 3 3-1M13 15l-1 4-3 1 1-3M4 20l3-3"/>',
  rotate_right: '<path d="M20 4v6h-6M19 10a8 8 0 1 0-2 6"/>',
  save: '<path d="M4 4h13l3 3v13H4zM8 4v6h8V4M8 20v-6h8v6"/>',
  science: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3M7.5 15h9"/>',
  settings: '<path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M5.5 18.5l2.1-2.1M16.4 7.6l2.1-2.1"/><rect x="7.5" y="7.5" width="9" height="9"/><rect x="10.5" y="10.5" width="3" height="3"/>',
  show_chart: '<path d="M3 17l6-6 4 4 8-9"/>',
  shuffle: '<path d="M3 7h4l10 10h4M17 4l4 3-4 3M3 17h4l3-3M14 10l3-3h4M17 14l4 3-4 3"/>',
  skip_next: '<path class="f" d="M5 4l10 8-10 8zM16 4h3v16h-3z"/>',
  south: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  sports_esports: '<path d="M5 8h14l2 8a2.5 2.5 0 0 1-4.3 1.7L14.5 15h-5l-2.2 2.7A2.5 2.5 0 0 1 3 16zM8 10.5v3M6.5 12h3"/><circle class="f" cx="15.5" cy="11" r="1"/><circle class="f" cx="17.5" cy="13" r="1"/>',
  square_foot: '<path d="M5 4v15h15zM9 15v-3.5L12.5 15z"/>',
  stop: '<rect class="f" x="6" y="6" width="12" height="12"/>',
  straighten: '<rect x="2" y="8" width="20" height="8"/><path d="M6 8v4M10 8v2.5M14 8v4M18 8v2.5"/>',
  table_chart: '<rect x="3" y="4" width="18" height="16"/><path d="M3 9h18M9 9v11M15 9v11"/>',
  text_rotation_none: '<path d="M7 14l5-10 5 10M9 11h6M4 19h15M16 16l3 3-3 3"/>',
  track_changes: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle class="f" cx="12" cy="12" r="1.8"/><path d="M12 3v4"/>',
  tune: '<path d="M4 7h16M4 17h16"/><rect class="f" x="7" y="4" width="5" height="6"/><rect class="f" x="13" y="14" width="5" height="6"/>',
  undo: '<path d="M4 7v6h6M5 13a7.5 7.5 0 1 1 2 5.5"/>',
  unfold_less: '<path d="M8 5l4 4 4-4M8 19l4-4 4 4"/>',
  unfold_more: '<path d="M8 9l4-4 4 4M8 15l4 4 4-4"/>',
  video_file: '<path d="M5 3h9l5 5v13H5zM14 3v5h5"/><path class="f" d="M10 11l5 3-5 3z"/>',
  videocam: '<rect x="3" y="6" width="13" height="12"/><path d="M16 10l5-3v10l-5-3"/>',
  visibility: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  visibility_off: '<path d="M3 3l18 18M10.6 5.2A10 10 0 0 1 12 5c6 0 10 7 10 7a16 16 0 0 1-3.2 4M6.5 6.8C3.8 8.6 2 12 2 12s4 7 10 7a9.7 9.7 0 0 0 4.5-1.1"/>',
  warning: '<path d="M12 3L2.5 20h19zM12 9v5"/><rect class="f" x="10.9" y="15.8" width="2.2" height="2.2"/>',
  zoom_in: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M10.5 7.5v6M7.5 10.5h6"/>',
  zoom_out: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M7.5 10.5h6"/>',
};

export function renderLegacyIcon(name) {
  const body = LEGACY_ICONS[name];
  if (!body) return null;
  return `<svg class="ms-svg" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
}

function upgradeOne(el) {
  if (!el || !el.classList || !el.classList.contains("ms")) return;
  if (el.childNodes.length === 1 && el.firstElementChild?.classList.contains("ms-svg")) return;
  const name = el.textContent.trim();
  if (!name) return;
  const svg = renderLegacyIcon(name);
  if (!svg) return;
  el.dataset.ms = name;
  el.innerHTML = svg;
}

function upgradeTree(root) {
  if (!root || root.nodeType !== 1) return;
  if (root.classList.contains("ms")) upgradeOne(root);
  for (const el of root.querySelectorAll(".ms")) upgradeOne(el);
}

if (typeof document !== "undefined") {
  if (!document.getElementById("kit-legacy-icons-css")) {
    const st = document.createElement("style");
    st.id = "kit-legacy-icons-css";
    st.textContent =
      ".ms{display:inline-flex;align-items:center;justify-content:center;width:1em;height:1em;overflow:visible;vertical-align:middle}" +
      ".ms>.ms-svg{width:1em;height:1em;display:block;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:square;stroke-linejoin:miter;flex:none}" +
      ".ms>.ms-svg .f{fill:currentColor;stroke:none}";
    (document.head || document.documentElement).appendChild(st);
  }
  const boot = () => {
    upgradeTree(document.body || document.documentElement);
    const mo = new MutationObserver((muts) => {
      for (const m of muts) {
        if (m.type === "characterData") {
          const p = m.target.parentElement;
          if (p && p.classList.contains("ms")) upgradeOne(p);
        } else if (m.type === "childList") {
          if (m.target.nodeType === 1 && m.target.classList.contains("ms")) upgradeOne(m.target);
          for (const n of m.addedNodes) {
            if (n.nodeType === 1) upgradeTree(n);
            else if (n.nodeType === 3 && m.target.nodeType === 1 && m.target.classList.contains("ms")) upgradeOne(m.target);
          }
        }
      }
    });
    mo.observe(document.body || document.documentElement, { childList: true, subtree: true, characterData: true });
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot, { once: true });
  else boot();
}
