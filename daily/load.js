(async function () {
  const source = new URL("/martini-daily/", window.location.origin);
  const shortPath = window.location.pathname;
  const fallback = document.getElementById("daily-loading");
  document.getElementById("daily-original").href = source.href + window.location.search + window.location.hash;

  // GitHub Pages assets share a cache. Revalidate the entry point and its page assets on each visit.
  const loadId = Date.now().toString();
  function freshUrl(path) {
    const url = new URL(path, source);
    if (url.origin === source.origin) url.searchParams.set("daily-refresh", loadId);
    return url.href;
  }

  function loadScript(original) {
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      for (const { name, value } of original.attributes) script.setAttribute(name, value);
      script.addEventListener("load", resolve, { once: true });
      script.addEventListener("error", reject, { once: true });
      script.src = freshUrl(original.getAttribute("src"));
      document.body.append(script);
    });
  }

  try {
    const response = await fetch(freshUrl(source.href), { cache: "no-store", redirect: "error" });
    if (!response.ok) throw new Error("Could not load the published daily.");

    const page = new DOMParser().parseFromString(await response.text(), "text/html");
    const scripts = [...page.querySelectorAll("script[src]")];
    if (!page.querySelector(".site-shell") || !scripts.length) throw new Error("Missing daily page content.");
    for (const script of scripts) script.remove();

    const base = document.createElement("base");
    base.href = source.href;
    for (const stylesheet of page.head.querySelectorAll('link[rel="stylesheet"]')) {
      stylesheet.href = freshUrl(stylesheet.getAttribute("href"));
    }
    for (const link of page.querySelectorAll("a[href]")) {
      const href = link.getAttribute("href");
      const target = new URL(href, source);
      if (target.origin === source.origin && [source.pathname, source.pathname + "index.html"].includes(target.pathname)) {
        link.href = shortPath + (href.startsWith("#") ? window.location.search : target.search) + target.hash;
      }
    }

    document.documentElement.lang = page.documentElement.lang;
    document.head.replaceChildren(base, ...page.head.childNodes);
    document.body.replaceChildren(...page.body.childNodes);
    // The app reads the issue data during startup, so its scripts must run in source order.
    for (const script of scripts) await loadScript(script);
  } catch {
    fallback.querySelector("#daily-load-status").textContent = "短地址暂时无法加载，请打开日报原地址。";
    document.body.replaceChildren(fallback);
  }
})();
