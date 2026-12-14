// Canonical URL shape for book and chapter routes, decided by a GitHub Pages
// spike (findjes-us/pages-routing-spike, 2026-12-13) with a.html, a/index.html,
// a/b.html, d.html, d/e.html and c.html deployed:
//
//   /a     200 a.html        /d     200 d.html (no 301 although d/ exists)
//   /a/    200 a/index.html  /d/    404
//   /a/b   200 a/b.html      /d/e   200 d/e.html
//   /a/b/  404               /c     200 c.html
//   /a.html 200 a.html       /c/    404
//
// Pages serves `name.html` for `/name` even when a `name/` directory exists, so
// book and chapter URLs have no trailing slash (Branch A): /matthew is served
// by matthew.html and /matthew/3 by matthew/3.html.
export const DIR_ROUTES_TRAILING_SLASH = false

export const SITE_ORIGIN = 'https://findjes.us'
