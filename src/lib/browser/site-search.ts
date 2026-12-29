const host = document.querySelector<HTMLElement>("[data-site-search]");

if (host) {
  const trigger = host.querySelector<HTMLButtonElement>(".site-search-trigger");
  const dialog = host.querySelector<HTMLDialogElement>("dialog");
  const close = host.querySelector<HTMLButtonElement>(".site-search-close");
  const input = host.querySelector<HTMLInputElement>("input");
  const status = host.querySelector<HTMLElement>(".site-search-status");
  const results = host.querySelector<HTMLUListElement>(".site-search-results");
  if (trigger && dialog && close && input && status && results) {
    const base = import.meta.env.BASE_URL.replace(/\/$/, "");
    let sequence = 0;
    let timer: ReturnType<typeof setTimeout>;

    const unavailable = () =>
      host.inert ||
      document.documentElement.classList.contains("show--preferences");
    const open = () => {
      if (unavailable() || dialog.open) return;
      dialog.showModal();
      input.focus();
    };
    trigger.addEventListener("click", open);
    close.addEventListener("click", () => dialog.close());
    window.addEventListener("keydown", (event) => {
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "k" &&
        !unavailable()
      ) {
        event.preventDefault();
        if (dialog.open) dialog.close();
        else open();
      }
    });

    input.addEventListener("input", () => {
      const query = input.value.trim();
      const current = ++sequence;
      clearTimeout(timer);
      results.replaceChildren();
      if (!query) {
        status.textContent = "Type to search the documentation.";
        return;
      }
      if (import.meta.env.DEV) {
        status.textContent = "Search is available in a production build.";
        return;
      }
      status.textContent = "Searching…";
      timer = setTimeout(async () => {
        try {
          const indexUrl = `${base}/pagefind/pagefind.js`;
          const pagefind = await import(/* @vite-ignore */ indexUrl);
          const matches = await pagefind.search(query, {
            filters: { section: "documentation" },
          });
          if (current !== sequence) return;
          type SearchPage = {
            url: string;
            meta: { title?: string };
            excerpt: string;
          };
          const matchesCount = matches?.results.length ?? 0;
          const docs = await Promise.all<SearchPage>(
            (matches?.results ?? [])
              .slice(0, 10)
              .map((match: { data: () => Promise<SearchPage> }) =>
                match.data(),
              ),
          );
          if (current !== sequence) return;
          for (const page of docs) {
            const item = document.createElement("li");
            const link = document.createElement("a");
            link.href = page.url;
            link.textContent = page.meta.title || "Documentation";
            const excerpt = document.createElement("p");
            const text = document.createElement("template");
            text.innerHTML = page.excerpt;
            excerpt.textContent = text.content.textContent;
            item.append(link, excerpt);
            results.append(item);
          }
          status.textContent =
            matchesCount > 10
              ? "Showing up to 10 results."
              : docs.length
                ? `${docs.length} ${docs.length === 1 ? "result" : "results"} found.`
                : "No results found.";
        } catch {
          if (current === sequence)
            status.textContent =
              "Search is unavailable. Please try again later.";
        }
      }, 200);
    });
    trigger.disabled = false;
  }
}
