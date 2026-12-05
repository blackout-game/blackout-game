/* Welcome to the Blackout — multi-page static site
 * Reads site/data/book.js, produced by tools/build_data.py.
 */
(function () {
  "use strict";

  var BOOK = window.BOOK;
  var RULES = window.BLACKOUT_RULES || null;
  var GLOSSARY = window.GLOSSARY || [];
  var body = document.body;
  var PAGE = body.getAttribute("data-page") || "home";
  var ROOT = body.getAttribute("data-root") || "";
  var chapterEl = document.getElementById("chapter");
  var pagerEl = document.getElementById("pager");
  var tocEl = document.getElementById("toc");
  var sidebarEl = document.getElementById("sidebar");
  var navToggle = document.querySelector(".nav-toggle:not([data-sidebar-toggle])");
  var primaryNav = document.getElementById("primary-nav");
  var toTopEl = document.getElementById("to-top");

  if (!BOOK || !Array.isArray(BOOK.chapters)) {
    if (chapterEl) {
      chapterEl.innerHTML =
        '<h1 class="chapter__title">The book data could not be loaded.</h1>' +
        '<p>Make sure <code>site/data/book.js</code> exists, then reload the page.</p>';
    }
    return;
  }

  var chapters = BOOK.chapters;
  var chapterById = new Map();
  var chapterIndex = new Map();
  var partById = new Map();
  var archetypeBySlug = new Map();
  var bestiaryBySlug = new Map();
  var bestiaryById = new Map();

  chapters.forEach(function (chapter, index) {
    chapterById.set(chapter.id, chapter);
    chapterIndex.set(chapter.id, index);
  });
  (BOOK.parts || []).forEach(function (part) {
    partById.set(part.id, part);
  });
  (BOOK.archetypes || []).forEach(function (archetype) {
    archetypeBySlug.set(archetype.slug, archetype);
  });
  (BOOK.bestiary || []).forEach(function (monster) {
    bestiaryBySlug.set(monster.slug, monster);
    bestiaryById.set(monster.id, monster);
  });

  /* ---------- Helpers ---------- */

  function make(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function el(tag, className, text, href) {
    var node = make(tag, className, text);
    if (href) node.href = href;
    return node;
  }

  function unique(values) {
    var seen = {};
    return (values || []).filter(function (value) {
      if (!value || seen[value]) return false;
      seen[value] = true;
      return true;
    });
  }

  function slugify(value) {
    return String(value || "")
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  var DICE_RE = /\b\d*d\d+(?:\s*[+-]\s*\d+)?\b/gi;
  var INLINE_LABEL_RE = /^([A-Z][A-Z0-9 /()'’&-]{2,}:)\s*/;

  function richText(text) {
    var value = String(text === undefined || text === null ? "" : text);
    var fragment = document.createDocumentFragment();
    var label = value.match(INLINE_LABEL_RE);
    if (label) {
      fragment.appendChild(make("strong", "inline-label", label[1]));
      value = value.slice(label[0].length);
    }
    var position = 0;
    var match;
    DICE_RE.lastIndex = 0;
    while ((match = DICE_RE.exec(value))) {
      if (match.index > position) {
        fragment.appendChild(document.createTextNode(value.slice(position, match.index)));
      }
      fragment.appendChild(make("span", "dice", match[0]));
      position = match.index + match[0].length;
    }
    if (position < value.length) {
      fragment.appendChild(document.createTextNode(value.slice(position)));
    }
    return fragment;
  }

  function makeRich(tag, className, text) {
    var node = make(tag, className);
    node.appendChild(richText(text));
    return node;
  }

  /* ---------- Glossary terms ---------- */

  var termMatcher = null;
  var termTooltipBound = false;

  function escapeRegExp(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function glossaryMatcher() {
    if (termMatcher || !GLOSSARY.length) return termMatcher;
    var aliases = [];
    var lookup = {};
    GLOSSARY.forEach(function (item) {
      (item.aliases || [item.term]).forEach(function (alias) {
        var key = String(alias).toLowerCase();
        if (!lookup[key]) {
          lookup[key] = item;
          aliases.push(String(alias));
        }
      });
    });
    aliases.sort(function (a, b) { return b.length - a.length; });
    termMatcher = {
      regex: new RegExp(
        "(^|[^\\w])(" + aliases.map(escapeRegExp).join("|") + ")(?=$|[^\\w])",
        "gi"
      ),
      lookup: lookup
    };
    return termMatcher;
  }

  function glossaryHref(item) {
    if (item.chapter) return chapterHref(item.chapter);
    if (item.page) return link(item.page);
    return "#";
  }

  function ensureTermTooltip() {
    var tooltip = document.getElementById("term-tooltip");
    if (tooltip) return tooltip;
    tooltip = make("div", "term-tooltip");
    tooltip.id = "term-tooltip";
    tooltip.setAttribute("role", "tooltip");
    tooltip.hidden = true;
    body.appendChild(tooltip);
    return tooltip;
  }

  function showTermTooltip(link) {
    var tip = ensureTermTooltip();
    var text = link.getAttribute("data-tip");
    if (!text) return;
    tip.textContent = text;
    tip.hidden = false;
    var rect = link.getBoundingClientRect();
    var width = tip.offsetWidth;
    var height = tip.offsetHeight;
    var left = Math.min(
      Math.max(8, rect.left + rect.width / 2 - width / 2),
      window.innerWidth - width - 8
    );
    var top = rect.bottom + 8;
    if (top + height > window.innerHeight - 8) {
      top = Math.max(8, rect.top - height - 8);
    }
    tip.style.left = left + "px";
    tip.style.top = top + "px";
  }

  function hideTermTooltip() {
    var tip = document.getElementById("term-tooltip");
    if (tip) tip.hidden = true;
  }

  function bindTermTooltip() {
    if (termTooltipBound) return;
    termTooltipBound = true;
    document.addEventListener("mouseover", function (event) {
      var link = event.target.closest(".term");
      if (link) showTermTooltip(link);
    });
    document.addEventListener("mouseout", function (event) {
      var link = event.target.closest(".term");
      if (!link) return;
      if (event.relatedTarget && link.contains(event.relatedTarget)) return;
      hideTermTooltip();
    });
    document.addEventListener("focusin", function (event) {
      var link = event.target.closest(".term");
      if (link) showTermTooltip(link);
    });
    document.addEventListener("focusout", function (event) {
      if (event.target.closest(".term")) hideTermTooltip();
    });
    document.addEventListener("scroll", hideTermTooltip, true);
    window.addEventListener("scroll", hideTermTooltip, { passive: true });
    window.addEventListener("resize", hideTermTooltip);
  }

  function annotateTextNode(node, matcher, seen) {
    var text = node.nodeValue;
    if (!text || text.length < 2) return;
    var regex = matcher.regex;
    regex.lastIndex = 0;
    var match;
    var position = 0;
    var fragment = document.createDocumentFragment();
    var linked = 0;
    while ((match = regex.exec(text))) {
      var start = match.index + match[1].length;
      var end = start + match[2].length;
      var item = matcher.lookup[match[2].toLowerCase()];
      if (!item || seen[item.term]) continue;
      seen[item.term] = true;
      if (start > position) {
        fragment.appendChild(document.createTextNode(text.slice(position, start)));
      }
      var linkNode = make("a", "term", match[2]);
      linkNode.href = glossaryHref(item);
      linkNode.setAttribute("data-tip", item.tip);
      linkNode.setAttribute("aria-describedby", "term-tooltip");
      fragment.appendChild(linkNode);
      position = end;
      linked += 1;
    }
    if (!linked) return;
    if (position < text.length) {
      fragment.appendChild(document.createTextNode(text.slice(position)));
    }
    node.parentNode.replaceChild(fragment, node);
  }

  function annotateGlossary(root) {
    var matcher = glossaryMatcher();
    if (!root || !matcher) return;
    var seen = {};
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        if (!node.nodeValue || !node.nodeValue.trim()) {
          return NodeFilter.FILTER_REJECT;
        }
        var parent = node.parentElement;
        if (!parent) return NodeFilter.FILTER_REJECT;
        if (parent.closest(
          "a,button,input,textarea,select,option,script,style,code,pre," +
          "h1,h2,h3,h4,h5,h6,summary,label,.chip,.button,.term," +
          ".page-header,.page-header__lede,.chapter__kicker,.chapter__title," +
          ".creation-panel,.section-title,.archetype-card__kicker,.archetype-card__tagline," +
          ".monster-card__kicker,.book-figure__caption," +
          ".stat-block,.stat-block__name,.stat-traits,.ability-card__name,.monster-card__name," +
          ".archetype-card__name," +
          ".bestiary-band,.bestiary-traits,.bestiary-table-wrap"
        )) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    var nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(function (node) {
      annotateTextNode(node, matcher, seen);
    });
    bindTermTooltip();
  }

  function link(path) {
    if (!ROOT) return path;
    return ROOT.replace(/\/+$/, "") + "/" + String(path).replace(/^\/+/, "");
  }

  function pageRange(chapter) {
    var end = chapter.pageEnd || chapter.page;
    return end && end !== chapter.page
      ? "pp. " + chapter.page + "–" + end
      : "p. " + chapter.page;
  }

  function asset(name) {
    return (BOOK.assets || []).find(function (item) {
      return item.src.split("/").pop() === name;
    });
  }

  function figure(name, extraClass) {
    var item = asset(name);
    if (!item) return null;
    var fig = make("figure", "book-figure " + (extraClass || ""));
    var img = make("img", "book-figure__image");
    img.src = link(item.src);
    img.alt = item.title;
    img.loading = "lazy";
    img.width = item.width;
    img.height = item.height;
    if (extraClass && extraClass.indexOf("book-figure--map") !== -1) {
      var opener = el("a", "book-figure__zoom", "", link(item.src));
      opener.target = "_blank";
      opener.rel = "noopener";
      opener.setAttribute("aria-label", "Open the full-size " + item.title);
      opener.appendChild(img);
      fig.appendChild(opener);
    } else {
      fig.appendChild(img);
    }
    var caption = make("figcaption", "book-figure__caption");
    caption.appendChild(make("strong", "", item.title + ". "));
    caption.appendChild(document.createTextNode(item.caption + " "));
    caption.appendChild(make("span", "book-figure__page", "p. " + item.page));
    fig.appendChild(caption);
    return fig;
  }

  function dice(count, sides) {
    var total = 0;
    for (var i = 0; i < count; i += 1) {
      total += 1 + Math.floor(Math.random() * sides);
    }
    return total;
  }

  function rollFormula(formula) {
    if (!formula) return null;
    var match = String(formula).match(/^(\d+)d(\d+)(?:\s*\+\s*(\d+))?$/);
    if (!match) return null;
    return dice(Number(match[1]), Number(match[2])) + Number(match[3] || 0);
  }

  function titleCase(text) {
    return String(text).replace(/\w\S*/g, function (word) {
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    });
  }

  var TITLE_SMALL_WORDS = /\b(a|an|and|as|at|but|by|for|from|in|into|nor|of|on|or|over|per|the|to|vs|via|with)\b/gi;
  var TITLE_EXCEPTIONS = {
    gm: "GM", npc: "NPC", sz: "SZ", szr: "SZR", bod: "BOD",
    agl: "AGL", sol: "SOL", wit: "WIT", mel: "MEL", bls: "BLS"
  };

  function displayTitle(value) {
    var text = String(value === undefined || value === null ? "" : value).toLowerCase();
    text = text.replace(/(^|[\s\-–—/])([a-z])/g, function (match, prefix, letter) {
      return prefix + letter.toUpperCase();
    });
    text = text.replace(TITLE_SMALL_WORDS, function (word, _group, offset, whole) {
      var before = whole.slice(0, offset).trim();
      var after = whole.slice(offset + word.length).trim();
      if (!before) return word;
      return after ? word.toLowerCase() : word.charAt(0).toUpperCase() + word.slice(1);
    });
    text = text.replace(/\b(gm|npc|sz|szr|bod|agl|sol|wit|mel|bls)\b/gi,
      function (word) { return TITLE_EXCEPTIONS[word.toLowerCase()] || word; });
    text = text.replace(/\bb\.u\.l\.l\.e\.t\.s\b/g, "B.U.L.L.E.T.s");
    return text;
  }

  /* ---------- Shell ---------- */

  function initDisplayControls() {
    var header = document.querySelector(".site-header");
    if (!header) return;
    var tools = make("div", "header-tools");

    var themeButton = make("button", "icon-button theme-toggle");
    themeButton.type = "button";

    function syncThemeButton() {
      var light = document.documentElement.getAttribute("data-theme") === "light";
      themeButton.textContent = light ? "☀" : "☾";
      themeButton.title = light ? "Switch to dark mode" : "Switch to light mode";
      themeButton.setAttribute("aria-label", themeButton.title);
    }

    themeButton.addEventListener("click", function () {
      var light = document.documentElement.getAttribute("data-theme") === "light";
      var next = light ? "dark" : "light";
      document.documentElement.setAttribute("data-theme", next);
      try {
        window.localStorage.setItem("blackout.theme", next);
      } catch (error) { /* ignore unavailable storage */ }
      syncThemeButton();
    });
    syncThemeButton();
    tools.appendChild(themeButton);

    var widthButton = make("button", "icon-button width-toggle");
    widthButton.type = "button";
    function syncWidthButton() {
      var wide = document.documentElement.getAttribute("data-width") === "wide";
      widthButton.textContent = wide ? "⤡" : "⤢";
      widthButton.title = wide ? "Use standard width" : "Use wide reading width";
      widthButton.setAttribute("aria-label", widthButton.title);
      widthButton.setAttribute("aria-pressed", String(wide));
    }
    widthButton.addEventListener("click", function () {
      var wide = document.documentElement.getAttribute("data-width") === "wide";
      var next = wide ? "normal" : "wide";
      document.documentElement.setAttribute("data-width", next);
      try {
        window.localStorage.setItem("blackout.width", next);
      } catch (error) { /* ignore unavailable storage */ }
      syncWidthButton();
    });
    syncWidthButton();
    tools.appendChild(widthButton);

    header.appendChild(tools);
  }

  function initShell() {
    initDisplayControls();
    var titleTimer = null;
    window.addEventListener("resize", function () {
      window.clearTimeout(titleTimer);
      titleTimer = window.setTimeout(fitPageTitle, 120);
    });
    if (navToggle && primaryNav) {
      navToggle.addEventListener("click", function () {
        var open = primaryNav.classList.toggle("primary-nav--open");
        if (open && sidebarEl) sidebarEl.classList.remove("sidebar--open");
        navToggle.setAttribute("aria-expanded", String(open));
        body.classList.toggle("nav-open", open);
      });
      document.addEventListener("click", function (event) {
        if (!primaryNav.classList.contains("primary-nav--open")) return;
        if (primaryNav.contains(event.target) || navToggle.contains(event.target)) return;
        primaryNav.classList.remove("primary-nav--open");
        navToggle.setAttribute("aria-expanded", "false");
        body.classList.remove("nav-open");
      });
    }

    if (toTopEl) {
      window.addEventListener("scroll", function () {
        toTopEl.hidden = window.scrollY < 600;
      }, { passive: true });
      toTopEl.addEventListener("click", function () {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }

    document.querySelectorAll("[data-print]").forEach(function (button) {
      button.addEventListener("click", function () { window.print(); });
    });
  }

  /* ---------- Block rendering ---------- */

  function renderBlocks(container, blocks) {
    var i = 0;
    while (i < blocks.length) {
      var block = blocks[i];

      if (block.type === "li") {
        var listItems = [];
        while (i < blocks.length && blocks[i].type === "li") {
          listItems.push(blocks[i]);
          i += 1;
        }
        container.appendChild(renderList(listItems));
        continue;
      }

      if (block.type === "quote") {
        var quotes = [];
        while (i < blocks.length && blocks[i].type === "quote") {
          quotes.push(blocks[i]);
          i += 1;
        }
        container.appendChild(renderQuote(quotes));
        continue;
      }

      switch (block.type) {
        case "h":
          var level = Math.min(6, Math.max(3, Number(block.level) || 3));
          container.appendChild(make("h" + level, "book-heading", block.text || ""));
          break;
        case "table":
          container.appendChild(renderTable(block));
          break;
        case "stats":
          container.appendChild(renderStats(block));
          break;
        default:
          if (block.text) {
            var paragraphClass = block.kind ? "block--" + block.kind : "";
            container.appendChild(makeRich("p", paragraphClass, block.text));
          }
      }
      i += 1;
    }
  }

  function renderQuote(quotes) {
    var quote = make("blockquote");
    quotes.forEach(function (item, index) {
      var text = (item.text || "").trim();
      if (!text) return;
      if (index > 0 && /^[-–—]/.test(text)) {
        quote.appendChild(makeRich("cite", "", text.replace(/^[-–—]\s*/, "")));
      } else {
        quote.appendChild(makeRich("p", "", text));
      }
    });
    return quote;
  }

  function renderList(items) {
    var root = make("ul", "book-list");
    var stack = [{ level: 0, list: root, lastItem: null }];

    items.forEach(function (block) {
      var level = Math.max(0, Number(block.level) || 0);
      var current = stack[stack.length - 1];

      while (stack.length > 1 && level < current.level) {
        stack.pop();
        current = stack[stack.length - 1];
      }
      if (level > current.level && current.lastItem) {
        var nested = make("ul", "book-list");
        current.lastItem.appendChild(nested);
        current = { level: level, list: nested, lastItem: null };
        stack.push(current);
      }
      var item = makeRich("li", block.kind ? "block--" + block.kind : "", block.text || "");
      current.list.appendChild(item);
      current.lastItem = item;
    });
    return root;
  }

  function renderTable(block) {
    var wrap = make("div", "table-wrap");
    var table = make("table", "book-table");
    if (block.page) table.appendChild(make("caption", "", "Table — p. " + block.page));

    var header = Array.isArray(block.header) ? block.header : [];
    var rows = Array.isArray(block.rows) ? block.rows : [];
    var columns = header.length;
    rows.forEach(function (row) {
      if (Array.isArray(row) && row.length > columns) columns = row.length;
    });

    if (header.length) {
      var thead = make("thead");
      var headerRow = make("tr");
      header.forEach(function (value) {
        headerRow.appendChild(makeRich("th", "", String(value)));
      });
      thead.appendChild(headerRow);
      table.appendChild(thead);
    }

    if (columns > 0) {
      var tbody = make("tbody");
      rows.forEach(function (row) {
        var cells = Array.isArray(row) ? row : [row];
        var tr = make("tr");
        for (var column = 0; column < columns; column += 1) {
          var value = cells[column];
          tr.appendChild(makeRich("td", "", value === undefined || value === null ? "" : String(value)));
        }
        tbody.appendChild(tr);
      });
      table.appendChild(tbody);
    }
    wrap.appendChild(table);
    return wrap;
  }

  function statValue(value) {
    if (value === undefined || value === null || value === "") return "—";
    return String(value);
  }

  function renderStats(block) {
    var card = make("article", "stat-block");
    card.setAttribute("aria-label", block.name + " stat block");
    card.id = "stat-" + String(block.name || "creature").toLowerCase().replace(/[^a-z0-9]+/g, "-");

    var head = make("div", "stat-block__head");
    head.appendChild(make("h4", "stat-block__name", displayTitle(block.name || "Creature")));
    head.appendChild(make("span", "stat-block__page", "p. " + block.page));
    card.appendChild(head);

    var bodyEl = make("div", "stat-block__body");
    var attributes = make("div", "stat-attributes");
    ["BOD", "AGL", "SOL", "WIT"].forEach(function (key) {
      var attribute = make("div", "stat-attribute");
      attribute.appendChild(make("span", "stat-attribute__label", key));
      attribute.appendChild(make("span", "stat-attribute__value",
        statValue((block.attributes || {})[key])));
      attributes.appendChild(attribute);
    });
    bodyEl.appendChild(attributes);

    var meta = make("dl", "stat-meta");
    [["Fatigue", block.fatigue], ["Defense", block.defense], ["Renown", block.renown]]
      .forEach(function (entry) {
        var row = make("div");
        row.appendChild(make("dt", "", entry[0]));
        row.appendChild(make("dd", "", statValue(entry[1])));
        meta.appendChild(row);
      });
    bodyEl.appendChild(meta);

    if (block.traits) {
      var traits = make("p", "stat-traits");
      traits.appendChild(make("span", "stat-traits__label", "Traits"));
      traits.appendChild(document.createTextNode(block.traits));
      bodyEl.appendChild(traits);
    }
    card.appendChild(bodyEl);
    return card;
  }

  function pageHeader(kicker, title, lede) {
    var header = make("header", "page-header");
    if (kicker) header.appendChild(make("p", "chapter__kicker", kicker));
    var heading = make("h1", "chapter__title", title);
    header.appendChild(heading);
    header.appendChild(make("hr", "chapter__rule"));
    if (lede) header.appendChild(make("p", "page-header__lede", lede));
    return header;
  }

  function fitPageTitle() {
    var title = document.querySelector(".chapter__title");
    if (!title) return;
    title.style.fontSize = "";
    title.style.whiteSpace = "nowrap";
    var size = parseFloat(window.getComputedStyle(title).fontSize);
    var minimum = 14;
    while (size > minimum && title.scrollWidth > title.clientWidth) {
      size -= 1;
      title.style.fontSize = size + "px";
    }
    if (title.scrollWidth > title.clientWidth && window.innerWidth < 640) {
      title.style.whiteSpace = "normal";
      title.style.fontSize = "";
    }
  }



  /* ---------- Rules reader ---------- */

  function chapterHref(id) {
    return link("rules.html?chapter=" + encodeURIComponent(id));
  }
  function buildSearchText(chapter) {
    var parts = [chapter.title, chapter.partTitle || ""];
    chapter.blocks.forEach(function (block) {
      if (block.text) parts.push(block.text);
      if (block.name) parts.push(block.name);
      if (block.traits) parts.push(block.traits);
      if (block.header) parts.push(block.header.join(" "));
      if (block.rows) block.rows.forEach(function (row) { parts.push(row.join(" ")); });
    });
    return parts.join(" ").toLowerCase();
  }

  function buildToc() {
    var groupIds = {};
    (BOOK.groups || []).forEach(function (group) {
      groupIds[group.id] = true;
    });
    function appendTocLink(parent, chapterId, className) {
      var chapter = chapterById.get(chapterId);
      if (!chapter) return null;
      var item = make("li");
      var chapterLink = make("a", "toc__link" + (className ? " " + className : ""));
      chapterLink.href = chapterHref(chapterId);
      chapterLink.dataset.chapter = chapterId;
      chapterLink.title = displayTitle(chapter.title);
      chapterLink.setAttribute("aria-label",
        displayTitle(chapter.title) + ", page " + chapter.page);
      chapterLink.appendChild(make("span", "", displayTitle(chapter.title)));
      chapterLink.appendChild(make("span", "toc__page", "p. " + chapter.page));
      item.appendChild(chapterLink);
      parent.appendChild(item);
      return item;
    }

    BOOK.parts.forEach(function (part) {
      if (part.id === "bestiary") {
        var bestiarySection = make("section", "toc__part");
        bestiarySection.dataset.part = part.id;
        bestiarySection.appendChild(make("p", "toc__part-title", part.title));
        var bestiaryList = make("ul", "toc__list");
        var bestiaryItem = make("li");
        var bestiaryLink = make("a", "toc__link");
        bestiaryLink.href = link("bestiary.html");
        bestiaryLink.setAttribute("aria-label",
          "All creatures, " + BOOK.bestiary.length + " entries");
        bestiaryLink.appendChild(make("span", "", "All creatures"));
        bestiaryLink.appendChild(make("span", "toc__page", BOOK.bestiary.length + " entries"));
        bestiaryItem.appendChild(bestiaryLink);
        bestiaryList.appendChild(bestiaryItem);
        bestiarySection.appendChild(bestiaryList);
        tocEl.appendChild(bestiarySection);
        return;
      }
      var section = make("section", "toc__part");
      section.dataset.part = part.id;
      section.appendChild(make("p", "toc__part-title", part.title));

      var list = make("ul", "toc__list");
      var orphanGroups = {};
      part.chapters.forEach(function (id) {
        var chapter = chapterById.get(id);
        if (!chapter) return;
        if (chapter.group && chapter.group !== id) {
          // Split children whose parent chapter/group was dropped (the Traits
          // List and the Planefall zones) still need a place in the contents.
          if (chapterById.has(chapter.group) || groupIds[chapter.group]) return;
          if (orphanGroups[chapter.group]) return;
          orphanGroups[chapter.group] = true;
          var groupItem = make("li", "toc__group");
          groupItem.appendChild(make("p", "toc__group-title",
            displayTitle(chapter.groupTitle || chapter.group)));
          var groupList = make("ul", "toc__sublist");
          part.chapters.forEach(function (childId) {
            var child = chapterById.get(childId);
            if (child && child.group === chapter.group) {
              appendTocLink(groupList, childId, "toc__link--child");
            }
          });
          groupItem.appendChild(groupList);
          list.appendChild(groupItem);
          return;
        }

        var item = appendTocLink(list, id);
        if (!item) return;
        var group = (BOOK.groups || []).find(function (candidate) {
          return candidate.id === id;
        });
        if (group && group.chapters.length) {
          var sublist = make("ul", "toc__sublist");
          group.chapters.forEach(function (childId) {
            appendTocLink(sublist, childId, "toc__link--child");
          });
          item.appendChild(sublist);
        }
      });
      section.appendChild(list);
      tocEl.appendChild(section);
    });

    var empty = make("p", "toc__empty", "No chapters match that search.");
    empty.id = "toc-empty";
    empty.hidden = true;
    tocEl.appendChild(empty);
  }

  function setActiveChapter(id) {
    tocEl.querySelectorAll(".toc__link").forEach(function (tocLink) {
      var active = tocLink.dataset.chapter === id;
      tocLink.classList.toggle("is-active", active);
      if (active) tocLink.setAttribute("aria-current", "page");
      else tocLink.removeAttribute("aria-current");
    });
  }

  function initSearch() {
    var searchEl = document.getElementById("search");
    if (!searchEl) return;
    chapters.forEach(function (chapter) {
      chapter._searchText = buildSearchText(chapter);
    });

    function applyFilter() {
      var query = searchEl.value.trim().toLowerCase();
      var anyVisible = false;
      tocEl.querySelectorAll(".toc__part").forEach(function (section) {
        var visibleInPart = 0;
        section.querySelectorAll(".toc__link").forEach(function (tocLink) {
          var chapter = chapterById.get(tocLink.dataset.chapter);
          if (!chapter) return;
          var matches = !query || chapter._searchText.indexOf(query) !== -1;
          tocLink.classList.toggle("is-hidden", !matches);
          var item = tocLink.parentElement;
          if (item.querySelector(".toc__sublist")) {
            item.classList.remove("is-hidden");
          } else {
            item.classList.toggle("is-hidden", !matches);
          }
          if (matches) visibleInPart += 1;
        });
        section.classList.toggle("is-hidden", visibleInPart === 0);
        if (visibleInPart > 0) anyVisible = true;
      });
      var empty = document.getElementById("toc-empty");
      if (empty) empty.hidden = anyVisible || !query;
    }

    searchEl.addEventListener("input", applyFilter);
    searchEl.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        searchEl.value = "";
        applyFilter();
        searchEl.blur();
      }
    });
    document.addEventListener("keydown", function (event) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchEl.focus();
        searchEl.select();
      }
    });
  }



  function closeNav() {
    if (sidebarEl) sidebarEl.classList.remove("sidebar--open");
    body.classList.remove("nav-open");
    var sidebarToggle = document.querySelector("[data-sidebar-toggle]");
    if (sidebarToggle) sidebarToggle.setAttribute("aria-expanded", "false");
  }

  function initSidebar() {
    if (!sidebarEl) return;
    var toggle = document.querySelector("[data-sidebar-toggle]");
    if (!toggle) return;
    toggle.addEventListener("click", function () {
      var open = sidebarEl.classList.toggle("sidebar--open");
      if (open && primaryNav) {
        primaryNav.classList.remove("primary-nav--open");
        navToggle.setAttribute("aria-expanded", "false");
      }
      body.classList.toggle("nav-open", open);
      toggle.setAttribute("aria-expanded", String(open));
    });
    document.addEventListener("click", function (event) {
      if (!sidebarEl.classList.contains("sidebar--open")) return;
      if (sidebarEl.contains(event.target) || toggle.contains(event.target)) return;
      closeNav();
    });
    sidebarEl.querySelectorAll(".toc__link").forEach(function (sidebarLink) {
      sidebarLink.addEventListener("click", closeNav);
    });
  }

  function slugId(text) {
    return String(text).toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function tagActionAnchors(container) {
    (BOOK.dm && BOOK.dm.actions || []).forEach(function (action) {
      var prefix = action.name + ":";
      var found = Array.prototype.find.call(container.querySelectorAll("p"), function (paragraph) {
        return paragraph.textContent.indexOf(prefix) === 0;
      });
      if (found) found.id = "action-" + slugId(action.name);
    });
  }

  function renderSkillIndex() {
    var section = make("section", "skill-index");
    var skillsCard = make("section", "skill-index__card");
    skillsCard.appendChild(make("h2", "section-title", "Skills"));

    var group = (BOOK.groups || []).find(function (candidate) {
      return candidate.id === "skill-descriptions-and-actions";
    });
    var list = make("ul", "skill-index__list");
    (group ? group.chapters : []).forEach(function (id) {
      var child = chapterById.get(id);
      if (!child) return;
      var item = make("li");
      var link = make("a", "skill-index__link");
      link.href = chapterHref(id);
      link.appendChild(make("span", "", displayTitle(child.title)));
      link.appendChild(make("span", "skill-index__meta", "p. " + child.page));
      item.appendChild(link);
      list.appendChild(item);
    });
    [["Melee (Small) / Melee (Large)", "weapons"],
     ["Guns (Small) / Guns (Large)", "ranged-weapons"],
     ["Archery", "ranged-weapons/archery"]].forEach(function (entry) {
      var child = chapterById.get(entry[1]);
      if (!child) return;
      var item = make("li");
      var link = make("a", "skill-index__link");
      link.href = chapterHref(entry[1]);
      link.appendChild(make("span", "", entry[0]));
      link.appendChild(make("span", "skill-index__meta", "combat · p. " + child.page));
      item.appendChild(link);
      list.appendChild(item);
    });
    skillsCard.appendChild(list);

    var actionsCard = make("section", "skill-index__card");
    actionsCard.appendChild(make("h2", "section-title", "Actions"));
    var actionList = make("ul", "skill-index__list");
    (BOOK.dm && BOOK.dm.actions || []).forEach(function (action) {
      var item = make("li");
      var link = make("a", "skill-index__link");
      link.href = chapterHref("major-and-minor-actions") + "#action-" + slugId(action.name);
      link.appendChild(make("span", "", displayTitle(action.name)));
      link.appendChild(make("span", "skill-index__meta", action.category));
      item.appendChild(link);
      actionList.appendChild(item);
    });
    actionsCard.appendChild(actionList);
    actionsCard.appendChild(el("a", "button button--ghost skill-index__actions",
      "Open the full action rules", chapterHref("major-and-minor-actions")));
    skillsCard.appendChild(make("p", "skill-index__note",
      "Combat skills are trained through the weapons chapters."));

    section.appendChild(skillsCard);
    section.appendChild(actionsCard);
    return section;
  }

  function renderRulesChapter(chapter) {
    chapterEl.replaceChildren();
    if (chapter.part === "bestiary") {
      var creature = bestiaryById.get(chapter.id);
      if (creature) {
        buildBestiaryEntry(creature, { back: false, showBestiaryLink: true });
        document.title = displayTitle(creature.name) + " — Welcome to the Blackout";
        return;
      }
    }
    var kicker = make("p", "chapter__kicker");
    var part = partById.get(chapter.part);
    kicker.appendChild(make("span", "", part ? part.title : chapter.partTitle || "The Blackout"));
    kicker.appendChild(make("span", "", pageRange(chapter)));
    chapterEl.appendChild(kicker);

    var title = make("h1", "chapter__title", displayTitle(chapter.title));
    title.id = "chapter-title";
    chapterEl.appendChild(title);
    chapterEl.appendChild(make("hr", "chapter__rule"));

    if (chapter.id === "preamble" ||
        chapter.id === "the-zones" ||
        /^the-zones\/1-/.test(chapter.id)) {
      var map = figure("planefall-map.png", "book-figure--map");
      if (map) chapterEl.appendChild(map);
    } else if (chapter.id === "cartographer-creation") {
      var sheet = figure("character-sheet.png", "book-figure--sheet");
      if (sheet) chapterEl.appendChild(sheet);
    }

    renderBlocks(chapterEl, chapter.blocks);
    if (chapter.id === "major-and-minor-actions") {
      tagActionAnchors(chapterEl);
    }
    if (chapter.id === "skill-descriptions-and-actions") {
      chapterEl.appendChild(renderSkillIndex());
    }
    renderPager(chapter);
    document.title = displayTitle(chapter.title) + " — Welcome to the Blackout";
  }

  function renderRulesIndex() {
    pagerEl.hidden = true;
    pagerEl.replaceChildren();
    chapterEl.replaceChildren();
    chapterEl.appendChild(pageHeader(
      "The complete playtest",
      "Rules of the Blackout",
      "Read the full playtest book, split into navigable chapters with the tables, stat blocks, and page references intact."
    ));

    var grid = make("div", "part-grid");
    BOOK.parts.forEach(function (part) {
      var card = make("a", "part-card");
      if (part.id === "bestiary") {
        card.href = link("bestiary.html");
        card.appendChild(make("h2", "part-card__title", part.title));
        card.appendChild(make("p", "part-card__desc", part.description || ""));
        card.appendChild(make("span", "part-card__count", BOOK.bestiary.length + " creatures · open the bestiary"));
        grid.appendChild(card);
        return;
      }
      var first = part.chapters.map(function (id) { return chapterById.get(id); }).find(Boolean);
      if (!first) return;
      card.href = chapterHref(first.id);
      card.appendChild(make("h2", "part-card__title", part.title));
      card.appendChild(make("p", "part-card__desc", part.description || ""));
      card.appendChild(make("span", "part-card__count", part.chapters.length + " chapters"));
      grid.appendChild(card);
    });
    chapterEl.appendChild(grid);

    var quick = make("section", "callout");
    quick.appendChild(make("h2", "", "Quick tools"));
    quick.appendChild(make("p", "", "The rules are the reference. These pages do the bookkeeping."));
    var links = make("div", "quick-links");
    [["character-sheet.html", "Character sheet"],
     ["hex-map.html", "Hex map"],
     ["dm-screen.html", "DM screen"],
     ["dm-screen.html#dm-encounters", "Encounter roller"]].forEach(function (pair) {
      links.appendChild(el("a", "button button--ghost", pair[1], link(pair[0])));
    });
    quick.appendChild(links);
    chapterEl.appendChild(quick);
    document.title = "Rules — Welcome to the Blackout";
  }

  function renderPager(chapter) {
    var series = chapter.group
      ? chapters.filter(function (candidate) { return candidate.group === chapter.group; })
      : chapters.filter(function (candidate) { return !candidate.group; });
    var index = series.map(function (candidate) { return candidate.id; }).indexOf(chapter.id);
    var prev = series[index - 1];
    var next = series[index + 1];
    pagerEl.replaceChildren();
    pagerEl.hidden = !prev && !next;

    if (prev) {
      var prevLink = make("a", "pager__prev");
      prevLink.href = chapterHref(prev.id);
      prevLink.setAttribute("aria-label", "Previous: " + displayTitle(prev.title));
      prevLink.appendChild(make("span", "pager__label", "Previous"));
      prevLink.appendChild(make("span", "pager__title", displayTitle(prev.title)));
      pagerEl.appendChild(prevLink);
    } else {
      pagerEl.appendChild(make("span"));
    }

    if (next) {
      var nextLink = make("a", "pager__next");
      nextLink.href = chapterHref(next.id);
      nextLink.setAttribute("aria-label", "Next: " + displayTitle(next.title));
      nextLink.appendChild(make("span", "pager__label", "Next"));
      nextLink.appendChild(make("span", "pager__title", displayTitle(next.title)));
      pagerEl.appendChild(nextLink);
    }
  }

  function initTocScroll() {
    var scroller = document.querySelector(".sidebar__scroller");
    if (!scroller) return;
    var key = "blackout.toc.scroll";
    var saved = 0;
    try {
      saved = Number(window.sessionStorage.getItem(key)) || 0;
    } catch (error) {
      saved = 0;
    }
    if (saved > 0) {
      window.requestAnimationFrame(function () {
        scroller.scrollTop = saved;
      });
    }
    var frame = null;
    function remember() {
      if (frame) window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(function () {
        try {
          window.sessionStorage.setItem(key, String(scroller.scrollTop));
        } catch (error) { /* ignore unavailable storage */ }
      });
    }
    scroller.addEventListener("scroll", remember, { passive: true });
    scroller.querySelectorAll(".toc__link").forEach(function (tocLink) {
      tocLink.addEventListener("click", function () {
        try {
          window.sessionStorage.setItem(key, String(scroller.scrollTop));
        } catch (error) { /* ignore unavailable storage */ }
      });
    });
  }

  function scrollActiveTocIntoView() {
    var active = tocEl.querySelector(".toc__link.is-active");
    var scroller = document.querySelector(".sidebar__scroller");
    if (!active || !scroller) return;
    window.requestAnimationFrame(function () {
      var rect = active.getBoundingClientRect();
      var box = scroller.getBoundingClientRect();
      if (rect.top >= box.top && rect.bottom <= box.bottom) return;
      var delta = rect.top - box.top - (box.height - rect.height) / 2;
      scroller.scrollTop = Math.max(0, scroller.scrollTop + delta);
    });
  }

  function initRules() {
    buildToc();
    initTocScroll();
    initSearch();
    initSidebar();
    var id = new URLSearchParams(window.location.search).get("chapter");
    var chapter = id ? chapterById.get(id) : null;
    if (chapter) {
      renderRulesChapter(chapter);
      setActiveChapter(id);
      scrollActiveTocIntoView();
    } else {
      renderRulesIndex();
      setActiveChapter("");
    }
    if (window.location.hash) {
      window.requestAnimationFrame(function () {
        var target;
        try {
          target = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
        } catch (error) {
          target = null;
        }
        if (target) target.scrollIntoView({ block: "start" });
        else window.scrollTo(0, 0);
      });
    } else {
      window.scrollTo(0, 0);
    }
  }

  /* ---------- Archetypes ---------- */

  function archetypeHref(slug) {
    return link("archetypes/" + slug + ".html");
  }

  function initArchetypes() {
    var archetypes = BOOK.archetypes || [];
    chapterEl.appendChild(pageHeader(
      "Four ways to survive",
      "Archetypes of the Blackout",
      "Your archetype is the shape of your competence: the skills you trained, the fatigue you can carry, and the tricks that keep you breathing."
    ));

    var grid = make("div", "archetype-grid");
    archetypes.forEach(function (archetype) {
      var card = make("a", "archetype-card");
      card.href = archetypeHref(archetype.slug);
      card.appendChild(make("p", "archetype-card__kicker",
        (archetype.keyStats || []).join(" · ") + " · p. " + archetype.page));
      card.appendChild(make("h2", "archetype-card__name", displayTitle(archetype.name)));
      card.appendChild(make("p", "archetype-card__tagline", archetype.tagline));
      var meta = make("div", "archetype-card__meta");
      meta.appendChild(make("span", "chip", "Fatigue " + archetype.fatigue.base +
        " + " + archetype.fatigue.perBody + "×BOD"));
      meta.appendChild(make("span", "chip", archetype.abilities.length + " abilities"));
      card.appendChild(meta);
      grid.appendChild(card);
    });
    chapterEl.appendChild(grid);

    var callout = make("section", "callout");
    callout.appendChild(make("h2", "", "Put it on a sheet"));
    callout.appendChild(make("p", "", "Open a blank cartographer sheet, or start with an archetype pre-filled."));
    var links = make("div", "quick-links");
    links.appendChild(el("a", "button", "Blank character sheet", link("character-sheet.html")));
    archetypes.forEach(function (archetype) {
      links.appendChild(el("a", "button button--ghost", displayTitle(archetype.name),
        link("character-sheet.html?archetype=" + archetype.slug)));
    });
    callout.appendChild(links);
    chapterEl.appendChild(callout);
    document.title = "Archetypes — Welcome to the Blackout";
  }

  function abilitySourceLabel(ability) {
    var source = ability.source;
    if (!source) return "";
    var range = source.pageEnd && source.pageEnd !== source.page
      ? "pp. " + source.page + "–" + source.pageEnd
      : "p. " + source.page;
    return source.name + " · " + range;
  }

  function abilityWeaponLine(weapon) {
    var line = make("p", "ability-weapon");
    line.appendChild(make("strong", "ability-weapon__label", "Weapon · "));
    line.appendChild(document.createTextNode(
      weapon.name + " · " + (weapon.tags || "—") +
      " · Limit " + (weapon.limit || "—") +
      " · " + (weapon.damage || "—")
    ));
    return line;
  }

  function appendAbilityDetails(card, ability) {
    if (ability.weapon) card.appendChild(abilityWeaponLine(ability.weapon));
    if (ability.details && ability.details.length) {
      var details = make("div", "ability-card__details");
      ability.details.forEach(function (detail) {
        if (!detail.text) return;
        details.appendChild(make("p", "ability-card__detail",
          (detail.type === "li" ? "• " : "") + detail.text));
      });
      card.appendChild(details);
    }
    if (ability.options && ability.options.length) {
      var options = make("div", "ability-card__options");
      options.appendChild(make("p", "ability-card__options-title",
        ability.optionMode === "one" ? "Choose one" : "Options"));
      ability.options.forEach(function (option) {
        var item = make("article", "ability-option");
        item.appendChild(make("h4", "ability-option__name",
          option.displayName || option.name));
        item.appendChild(make("p", "", option.text));
        options.appendChild(item);
      });
      card.appendChild(options);
    }
  }

  function abilityCard(ability, opts) {
    var options = opts || {};
    var card = make("article", "ability-card ability-card--" + (ability.kind || "active"));
    if (ability.chosenOption) card.classList.add("ability-card--chosen");
    var head = make("div", "ability-card__head");
    head.appendChild(make("h3", "ability-card__name",
      ability.displayName || titleCase(ability.name || "Ability")));
    head.appendChild(make("span", "chip chip--type",
      ability.type || titleCase(ability.kind || "ability")));
    card.appendChild(head);
    var sourceLabel = abilitySourceLabel(ability);
    if (sourceLabel) {
      card.appendChild(make("p", "ability-card__source", sourceLabel));
    }
    if (ability.chosenOption) {
      var chosen = make("p", "ability-card__chosen");
      chosen.appendChild(make("strong", "", "Chosen: "));
      chosen.appendChild(document.createTextNode(
        ability.chosenOption.displayName || ability.chosenOption.name));
      card.appendChild(chosen);
    }
    card.appendChild(make("p", "ability-card__description",
      ability.description || ability.summary || ""));
    if (!options.compact && !options.skipOptions) appendAbilityDetails(card, ability);
    return card;
  }

  function initArchetypePage() {
    var slug = body.getAttribute("data-slug");
    var archetype = archetypeBySlug.get(slug);
    if (!archetype) {
      chapterEl.appendChild(pageHeader("Not found", "That archetype is not in the Blackout.",
        "Return to the archetype index to choose another path."));
      chapterEl.appendChild(el("a", "button", "Browse all archetypes", link("archetypes/index.html")));
      document.title = "Archetype not found — Welcome to the Blackout";
      return;
    }
    var list = BOOK.archetypes || [];
    var index = list.map(function (item) { return item.slug; }).indexOf(slug);
    var chapter = chapterById.get(archetype.id);

    var header = make("header", "page-header archetype-hero");
    header.appendChild(make("p", "chapter__kicker",
      "Archetype · " + pageRange(archetype)));
    header.appendChild(make("h1", "chapter__title", displayTitle(archetype.name)));
    header.appendChild(make("hr", "chapter__rule"));
    header.appendChild(make("p", "page-header__lede", archetype.tagline));
    var actions = make("div", "quick-links");
    actions.appendChild(el("a", "button", "Build this cartographer",
      link("character-sheet.html?archetype=" + slug)));
    if (chapter) actions.appendChild(el("a", "button button--ghost", "Read in the book",
      chapterHref(chapter.id)));
    header.appendChild(actions);
    chapterEl.appendChild(header);

    var facts = make("dl", "fact-grid");
    [["Key Stats", (archetype.keyStats || []).join(" & ")],
     ["Suggested array", archetype.suggestedArray],
     ["Fatigue", archetype.fatigue.text],
     ["Training", archetype.training]].forEach(function (entry) {
      var fact = make("div", "fact");
      fact.appendChild(make("dt", "", entry[0]));
      fact.appendChild(make("dd", "", entry[1] || "—"));
      facts.appendChild(fact);
    });
    chapterEl.appendChild(facts);

    chapterEl.appendChild(make("h2", "section-title", "Abilities"));
    var abilities = make("div", "ability-list");
    archetype.abilities.forEach(function (ability) {
      abilities.appendChild(abilityCard(ability));
    });
    chapterEl.appendChild(abilities);

    if (chapter) {
      var details = make("details", "source-details");
      details.appendChild(make("summary", "", "Full playtest text · " + pageRange(chapter)));
      renderBlocks(details, chapter.blocks);
      chapterEl.appendChild(details);
    }

    var pager = make("nav", "card-pager");
    pager.setAttribute("aria-label", "Archetypes");
    var prev = list[index - 1];
    var next = list[index + 1];
    if (prev) pager.appendChild(el("a", "pager__prev",
      "← " + displayTitle(prev.name), archetypeHref(prev.slug)));
    if (next) pager.appendChild(el("a", "pager__next",
      displayTitle(next.name) + " →", archetypeHref(next.slug)));
    if (prev || next) chapterEl.appendChild(pager);

    document.title = displayTitle(archetype.name) + " — Welcome to the Blackout";
  }


  /* ---------- Bestiary ---------- */

  function bestiaryHref(slug) {
    return link("bestiary.html?creature=" + encodeURIComponent(slug));
  }

  function monsterAttributes(monster) {
    var wrap = make("div", "monster-card__stats");
    ["BOD", "AGL", "SOL", "WIT"].forEach(function (key) {
      var stat = make("span", "monster-card__stat");
      stat.appendChild(make("span", "monster-card__stat-label", key));
      stat.appendChild(make("span", "monster-card__stat-value",
        statValue((monster.attributes || {})[key])));
      wrap.appendChild(stat);
    });
    return wrap;
  }

  function monsterCard(monster) {
    var card = make("a", "monster-card");
    card.href = bestiaryHref(monster.slug);
    card.dataset.kind = monster.kind;
    card.appendChild(make("p", "monster-card__kicker",
      monster.kindLabel + (monster.subtype ? " · " + monster.subtype : "") + " · p. " + monster.page));
    card.appendChild(make("h2", "monster-card__name", displayTitle(monster.name)));
    card.appendChild(monsterAttributes(monster));
    var meta = make("div", "monster-card__meta");
    meta.appendChild(make("span", "chip", "Renown " + statValue(monster.renown)));
    meta.appendChild(make("span", "chip", "Fatigue " + statValue(monster.fatigue)));
    meta.appendChild(make("span", "chip", "Defense " + statValue(monster.defense)));
    card.appendChild(meta);
    return card;
  }

  function initBestiaryIndex() {
    var monsters = BOOK.bestiary || [];
    chapterEl.appendChild(pageHeader(
      "Every thing that wants you dead",
      "Bestiary",
      "Stat blocks, traits, attacks, and tension moves for the human(oid)s, beasts, and demons of the Blackout."
    ));

    var controls = make("div", "filter-bar");
    var search = make("input", "input filter-bar__search");
    search.type = "search";
    search.placeholder = "Search by name, trait, or attack…";
    search.setAttribute("aria-label", "Search the bestiary");
    controls.appendChild(search);

    var chips = make("div", "chips");
    [["all", "All " + monsters.length], ["humanoid", "Human(oid)s"],
     ["beast", "Beasts"], ["demon", "Demons"]].forEach(function (pair, index) {
      var button = make("button", "chip chip--button" + (index === 0 ? " is-active" : ""), pair[1]);
      button.type = "button";
      button.dataset.kind = pair[0];
      chips.appendChild(button);
    });
    controls.appendChild(chips);

    var views = make("div", "bestiary-views");
    var cardsButton = make("button", "chip chip--button is-active", "Cards");
    cardsButton.type = "button";
    var tableButton = make("button", "chip chip--button", "Table");
    tableButton.type = "button";
    views.appendChild(cardsButton);
    views.appendChild(tableButton);
    controls.appendChild(views);
    chapterEl.appendChild(controls);

    var grid = make("div", "monster-grid");
    monsters.forEach(function (monster) { grid.appendChild(monsterCard(monster)); });
    chapterEl.appendChild(grid);

    var tableWrap = make("div", "table-wrap bestiary-table-wrap");
    tableWrap.hidden = true;
    var table = make("table", "bestiary-table");
    var columns = [
      { key: "name", label: "Name", value: function (monster) { return displayTitle(monster.name); } },
      { key: "kind", label: "Type", value: function (monster) { return monster.kindLabel; } },
      { key: "page", label: "Page", value: function (monster) { return monster.page; } },
      { key: "renown", label: "Renown", value: function (monster) { return monster.renown; } },
      { key: "bod", label: "BOD", value: function (monster) { return monster.attributes.BOD; } },
      { key: "agl", label: "AGL", value: function (monster) { return monster.attributes.AGL; } },
      { key: "sol", label: "SOL", value: function (monster) { return monster.attributes.SOL; } },
      { key: "wit", label: "WIT", value: function (monster) { return monster.attributes.WIT; } },
      { key: "fatigue", label: "Fatigue", value: function (monster) { return monster.fatigue; } },
      { key: "defense", label: "Defense", value: function (monster) { return monster.defense; } }
    ];
    var thead = make("thead");
    var headerRow = make("tr");
    columns.forEach(function (column) {
      var th = make("th", "", column.label);
      th.dataset.sort = column.key;
      headerRow.appendChild(th);
    });
    thead.appendChild(headerRow);
    table.appendChild(thead);
    var tbody = make("tbody");

    function rowText(monster) {
      return [monster.name, monster.kindLabel, monster.subtype, monster.page,
        monster.renown, monster.attributes.BOD, monster.attributes.AGL,
        monster.attributes.SOL, monster.attributes.WIT, monster.fatigue,
        monster.defense].join(" ").toLowerCase();
    }

    var sortKey = "name";
    var sortAsc = true;
    function renderTable() {
      tbody.replaceChildren();
      var ordered = monsters.slice().sort(function (a, b) {
        var column = columns.find(function (item) { return item.key === sortKey; });
        var av = column.value(a);
        var bv = column.value(b);
        if (typeof av === "number" || typeof bv === "number") {
          return sortAsc ? (Number(av) - Number(bv)) : (Number(bv) - Number(av));
        }
        return sortAsc ? String(av).localeCompare(String(bv)) : String(bv).localeCompare(String(av));
      });
      ordered.forEach(function (monster) {
        var tr = make("tr");
        tr.dataset.kind = monster.kind;
        tr.dataset.text = rowText(monster);
        columns.forEach(function (column) {
          var td = make("td");
          if (column.key === "name") {
            td.appendChild(el("a", "bestiary-table__link", displayTitle(monster.name), bestiaryHref(monster.slug)));
          } else {
            td.textContent = statValue(column.value(monster));
          }
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
    }
    renderTable();
    table.appendChild(tbody);
    tableWrap.appendChild(table);
    chapterEl.appendChild(tableWrap);

    var empty = make("p", "empty-state", "No creatures match those filters.");
    empty.hidden = true;
    chapterEl.appendChild(empty);

    var activeKind = "all";
    var activeView = "cards";
    function applyFilter() {
      var query = search.value.trim().toLowerCase();
      var visible = 0;
      grid.querySelectorAll(".monster-card").forEach(function (card) {
        var matchesKind = activeKind === "all" || card.dataset.kind === activeKind;
        var matchesQuery = !query || card.textContent.toLowerCase().indexOf(query) !== -1;
        card.hidden = !(matchesKind && matchesQuery);
        if (!card.hidden && activeView === "cards") visible += 1;
      });
      tbody.querySelectorAll("tr").forEach(function (row) {
        var matchesKind = activeKind === "all" || row.dataset.kind === activeKind;
        var matchesQuery = !query || row.dataset.text.indexOf(query) !== -1;
        row.hidden = !(matchesKind && matchesQuery);
        if (!row.hidden && activeView === "table") visible += 1;
      });
      empty.hidden = visible > 0;
    }

    function setView(view) {
      activeView = view;
      cardsButton.classList.toggle("is-active", view === "cards");
      tableButton.classList.toggle("is-active", view === "table");
      grid.hidden = view !== "cards";
      tableWrap.hidden = view !== "table";
      applyFilter();
    }

    cardsButton.addEventListener("click", function () { setView("cards"); });
    tableButton.addEventListener("click", function () { setView("table"); });

    headerRow.addEventListener("click", function (event) {
      var th = event.target.closest("th");
      if (!th) return;
      var key = th.dataset.sort;
      if (sortKey === key) sortAsc = !sortAsc;
      else { sortKey = key; sortAsc = true; }
      columns.forEach(function (column) {
        var cell = headerRow.querySelector('th[data-sort="' + column.key + '"]');
        cell.classList.toggle("is-sorted", column.key === sortKey);
        cell.classList.toggle("is-sorted-asc", column.key === sortKey && sortAsc);
        cell.classList.toggle("is-sorted-desc", column.key === sortKey && !sortAsc);
      });
      renderTable();
      applyFilter();
    });

    search.addEventListener("input", applyFilter);
    chips.addEventListener("click", function (event) {
      var button = event.target.closest(".chip--button");
      if (!button) return;
      activeKind = button.dataset.kind;
      chips.querySelectorAll(".chip--button").forEach(function (chip) {
        chip.classList.toggle("is-active", chip === button);
      });
      applyFilter();
    });
    document.title = "Bestiary — Welcome to the Blackout";
  }


  function splitNamedLines(lines) {
    return (lines || []).map(function (line) {
      var index = line.indexOf(":");
      if (index > 0) {
        return { name: line.slice(0, index).trim(), text: line.slice(index + 1).trim() };
      }
      return { name: "", text: line };
    });
  }

  function buildBestiaryEntry(monster, opts) {
    opts = opts || {};
    var header = make("header", "page-header");
    header.appendChild(make("p", "chapter__kicker",
      "Bestiary · " + monster.kindLabel + (monster.subtype ? " · " + monster.subtype : "") +
      " · p. " + monster.page));
    header.appendChild(make("h1", "chapter__title", displayTitle(monster.name)));
    header.appendChild(make("hr", "chapter__rule"));
    if (monster.summary) header.appendChild(make("p", "page-header__lede", monster.summary));
    var actions = make("div", "quick-links");
    if (opts.back) actions.appendChild(el("a", "button button--ghost", "← All creatures", link("bestiary.html")));
    if (opts.showBestiaryLink) actions.appendChild(el("a", "button button--ghost", "Open in the bestiary", bestiaryHref(monster.slug)));
    header.appendChild(actions);
    chapterEl.appendChild(header);

    var band = make("div", "bestiary-band");
    [["BOD", monster.attributes.BOD], ["AGL", monster.attributes.AGL],
     ["SOL", monster.attributes.SOL], ["WIT", monster.attributes.WIT],
     ["Fatigue", monster.fatigue], ["Defense", monster.defense],
     ["Renown", monster.renown]].forEach(function (entry) {
      var cell = make("div", "bestiary-band__item");
      cell.appendChild(make("span", "bestiary-band__label", entry[0]));
      cell.appendChild(make("strong", "bestiary-band__value", statValue(entry[1])));
      band.appendChild(cell);
    });
    chapterEl.appendChild(band);
    if (monster.traits) {
      var traits = make("p", "bestiary-traits");
      traits.appendChild(make("strong", "", "Traits · "));
      traits.appendChild(document.createTextNode(monster.traits));
      chapterEl.appendChild(traits);
    }

    var layout = make("div", "bestiary-entry");
    var main = make("div", "bestiary-entry__main");

    [["Abilities", monster.abilities, ""],
     ["Occult", monster.occult, " ability-card--occult"]].forEach(function (section) {
      if (!section[1].length) return;
      main.appendChild(make("h2", "section-title", section[0]));
      var list = make("div", "ability-list");
      splitNamedLines(section[1]).forEach(function (ability) {
        var card = make("article", "ability-card" + section[2]);
        if (ability.name) card.appendChild(make("h3", "ability-card__name", ability.name));
        card.appendChild(make("p", "", ability.text));
        list.appendChild(card);
      });
      main.appendChild(list);
    });

    [["Attacks", monster.attacks], ["Tension moves", monster.tension]].forEach(function (section) {
      if (!section[1].length) return;
      main.appendChild(make("h2", "section-title", section[0]));
      var list = make("ul", "attack-list");
      section[1].forEach(function (line) { list.appendChild(make("li", "", line)); });
      main.appendChild(list);
    });
    layout.appendChild(main);

    var aside = make("aside", "bestiary-entry__aside");
    var uses = [];
    (BOOK.encounters.tables || []).forEach(function (table) {
      table.rows.forEach(function (row) {
        if (row.creature === monster.slug) {
          uses.push({ table: table.label, roll: row.roll, text: row.text });
        }
      });
    });
    if (uses.length) {
      var panel = make("section", "side-panel");
      panel.appendChild(make("h2", "", "In the encounter tables"));
      uses.slice(0, 8).forEach(function (use) {
        var item = make("div", "side-panel__item");
        item.appendChild(make("span", "chip", use.table + " · " + use.roll));
        item.appendChild(make("p", "", use.text));
        panel.appendChild(item);
      });
      panel.appendChild(el("a", "button button--ghost", "Open encounter roller",
        link("dm-screen.html?table=" + encodeURIComponent(uses[0].table) + "#dm-encounters")));
      aside.appendChild(panel);
    }
    if (monster.aliases.length > 1) {
      var aliasPanel = make("section", "side-panel");
      aliasPanel.appendChild(make("h2", "", "Also called"));
      aliasPanel.appendChild(make("p", "", monster.aliases.join(" · ")));
      aside.appendChild(aliasPanel);
    }
    layout.appendChild(aside);
    chapterEl.appendChild(layout);

    if (opts.pager) {
      var monsters = BOOK.bestiary || [];
      var index = monsters.map(function (item) { return item.slug; }).indexOf(monster.slug);
      var pager = make("nav", "card-pager");
      pager.setAttribute("aria-label", "Bestiary");
      var prev = monsters[index - 1];
      var next = monsters[index + 1];
      if (prev) pager.appendChild(el("a", "pager__prev", "← " + displayTitle(prev.name), bestiaryHref(prev.slug)));
      if (next) pager.appendChild(el("a", "pager__next", displayTitle(next.name) + " →", bestiaryHref(next.slug)));
      if (prev || next) chapterEl.appendChild(pager);
    }
  }

  function initBestiaryEntry() {
    var slug = new URLSearchParams(window.location.search).get("creature");
    var monster = slug ? bestiaryBySlug.get(slug) : null;
    if (!monster) {
      chapterEl.appendChild(pageHeader("Not found", "That creature is not in the bestiary.",
        "Return to the bestiary index to browse every stat block."));
      chapterEl.appendChild(el("a", "button", "Browse all creatures", link("bestiary.html")));
      document.title = "Creature not found — Welcome to the Blackout";
      return;
    }
    buildBestiaryEntry(monster, { back: true, pager: true, showBestiaryLink: false });
    document.title = displayTitle(monster.name) + " — Bestiary — Welcome to the Blackout";
  }


  /* ---------- Character sheet ---------- */

  var SHEET_KEY = "blackout.character.v1";
  var CREATION_KEY = "blackout.character-creation.v1";
  var DM_KEY = "blackout.dm-screen.v1";
  var ATTR_KEYS = ["BOD", "AGL", "SOL", "WIT", "MEL", "BLS"];
  var CREATION_STEPS = [
    { id: "name", label: "Name", title: "Who is left?" },
    { id: "mutation", label: "Mutation", title: "Choose a mutation" },
    { id: "origin", label: "Origin", title: "Choose an origin" },
    { id: "reason", label: "Reason", title: "Choose a reason" },
    { id: "archetype", label: "Archetype", title: "Choose an archetype" },
    { id: "training", label: "Training", title: "Assign training" },
    { id: "attributes", label: "Attributes", title: "Determine attributes" },
    { id: "loadout", label: "Loadout", title: "Choose a loadout" },
    { id: "review", label: "Review", title: "Review your cartographer" }
  ];
  var REASON_OPTIONS = [
    { name: "Survival", attr: "BOD", attrName: "Body" },
    { name: "Exploration", attr: "AGL", attrName: "Agility" },
    { name: "Community", attr: "WIT", attrName: "Wits" },
    { name: "Understanding", attr: "SOL", attrName: "Soul" },
    { name: "Power", attr: "MEL", attrName: "Melee" },
    { name: "The Hunt", attr: "BLS", attrName: "Ballistics" }
  ];

  function sheetField(label, input, hint) {
    var wrapper = make("label", "field");
    wrapper.appendChild(make("span", "field__label", label));
    wrapper.appendChild(input);
    if (hint) wrapper.appendChild(make("span", "field__hint", hint));
    return wrapper;
  }

  function sheetInput(name, type, placeholder, value) {
    var input = make("input", "input");
    input.name = name;
    input.type = type || "text";
    if (placeholder) input.placeholder = placeholder;
    if (value !== undefined) input.value = value;
    return input;
  }

  function sheetTextarea(name, rows, placeholder) {
    var input = make("textarea", "input");
    input.name = name;
    input.rows = rows || 3;
    if (placeholder) input.placeholder = placeholder;
    return input;
  }

  function sheetSection(form, title, fields) {
    var section = make("section", "sheet-section");
    section.appendChild(make("h2", "sheet-section__title", title));
    var grid = make("div", "sheet-grid");
    fields.forEach(function (field) { grid.appendChild(field); });
    section.appendChild(grid);
    form.appendChild(section);
    return section;
  }

  function sheetTraitCatalog() {
    return RULES && Array.isArray(RULES.traits) ? RULES.traits : [];
  }

  function weaponCatalog() {
    var sources = [
      ["melee-weapons", "MEL", "Melee"],
      ["ranged-weapons/pistol", "BLS", "Pistol"],
      ["ranged-weapons/buck", "BLS", "Buck"],
      ["ranged-weapons/rifle", "BLS", "Rifle"],
      ["ranged-weapons/flare", "BLS", "Flare"],
      ["ranged-weapons/archery", "BLS", "Archery"],
      ["ranged-weapons/misc", "BLS", "Misc"],
      ["rare-weapons", "BLS", "Rare"]
    ];
    var catalog = [];
    sources.forEach(function (source) {
      var chapter = chapterById.get(source[0]);
      if (!chapter) return;
      chapter.blocks.forEach(function (block) {
        if (block.type !== "table") return;
        var header = block.header || [];
        var nameIndex = header.indexOf("NAME");
        var tagsIndex = header.indexOf("TAGS");
        var limitIndex = header.indexOf("LIMIT");
        var damageIndex = header.indexOf("DAMAGE xHITS");
        if (nameIndex === -1 || damageIndex === -1) return;
        block.rows.forEach(function (row) {
          catalog.push({
            name: row[nameIndex] || "",
            skill: source[1],
            limit: limitIndex === -1 ? "" : row[limitIndex] || "",
            damage: row[damageIndex] || "",
            tags: tagsIndex === -1 ? "" : row[tagsIndex] || "",
            category: source[2]
          });
        });
      });
    });
    return catalog;
  }

  function initCharacterSheet() {
    var archetypes = BOOK.archetypes || [];
    var selectedSlug = new URLSearchParams(window.location.search).get("archetype");
    var selected = archetypeBySlug.get(selectedSlug) || null;

    chapterEl.appendChild(pageHeader(
      "Playtest sheet · digital",
      "Cartographer character sheet",
      "Build a cartographer step by step, or edit the full sheet directly. Everything stays in this browser until you export it as JSON."
    ));

    var media = figure("character-sheet.png", "book-figure--sheet");
    var sheetMedia = make("details", "source-details sheet-media");
    sheetMedia.appendChild(make("summary", "", "Original printable sheet"));
    if (media) sheetMedia.appendChild(media);
    sheetMedia.appendChild(make("p", "", "A clean, printable cartographer sheet you can also export as JSON below."));

    var status = make("p", "save-status play-toolbar__status");
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    status.textContent = "No local save yet.";

    var playToolbar = make("div", "play-toolbar");
    var playToolbarTitle = make("div", "play-toolbar__title");
    playToolbarTitle.appendChild(make("span", "play-toolbar__kicker", "Cartographer"));
    var playName = make("strong", "play-toolbar__name", "Character sheet");
    playToolbarTitle.appendChild(playName);
    var toolbarActions = make("div", "play-toolbar__actions");
    playToolbar.appendChild(playToolbarTitle);
    playToolbar.appendChild(toolbarActions);
    playToolbar.appendChild(status);

    var form = make("form", "sheet-form play-sheet");
    form.autocomplete = "off";

    var archetypeSelect = make("select", "input");
    archetypeSelect.name = "archetype";
    var placeholderOption = make("option", "", "— choose an archetype —");
    placeholderOption.value = "";
    archetypeSelect.appendChild(placeholderOption);
    archetypes.forEach(function (archetype) {
      var option = make("option", "", displayTitle(archetype.name));
      option.value = archetype.slug;
      archetypeSelect.appendChild(option);
    });
    if (selected) archetypeSelect.value = selected.slug;

    function makeSelect(name, groupId, placeholderText) {
      var select = make("select", "input");
      select.name = name;
      var first = make("option", "", placeholderText);
      first.value = "";
      select.appendChild(first);
      var group = (BOOK.groups || []).find(function (candidate) {
        return candidate.id === groupId;
      });
      (group ? group.chapters : []).forEach(function (chapterId) {
        var chapter = chapterById.get(chapterId);
        if (!chapter) return;
        var option = make("option", "", displayTitle(chapter.title));
        option.value = displayTitle(chapter.title);
        select.appendChild(option);
      });
      return select;
    }

    var originSelect = makeSelect("origin", "origins", "— choose an origin —");
    var mutationSelect = makeSelect("mutation", "mutations-and-more", "— choose a mutation —");

    var reasonOptions = RULES ? RULES.reasons : REASON_OPTIONS.map(function (reason) {
      return {
        id: reason.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        name: reason.name,
        attribute: reason.attr,
        attributeLabel: reason.attrName
      };
    });
    var reasonSelect = make("select", "input");
    reasonSelect.name = "reason";
    var reasonPlaceholder = make("option", "", "— choose a reason —");
    reasonPlaceholder.value = "";
    reasonSelect.appendChild(reasonPlaceholder);
    reasonOptions.forEach(function (reason) {
      var option = make("option", "", reason.name + " (+1 " + reason.attribute + ")");
      option.value = reason.name;
      reasonSelect.appendChild(option);
    });

    var identitySection = sheetSection(form, "Cartographer", [
      sheetField("Cartographer name", sheetInput("name", "text", "Who is left?")),
      sheetField("Mutation", mutationSelect),
      sheetField("Archetype", archetypeSelect),
      sheetField("Origin", originSelect),
      sheetField("Reason", reasonSelect)
    ]);
    identitySection.classList.add("play-identity");
    var identityDisplays = [];
    identitySection.querySelectorAll(".field").forEach(function (field) {
      var input = field.querySelector(".input");
      if (!input) return;
      var display = make("span", "play-identity__value");
      display.dataset.for = input.name;
      field.appendChild(display);
      identityDisplays.push({ input: input, display: display });
    });
    identitySection.appendChild(playToolbar);

    var attributes = make("div", "sheet-grid sheet-grid--attributes");
    var attributeButtons = [];
    ["BOD", "AGL", "SOL", "WIT", "MEL", "BLS"].forEach(function (key) {
      var input = sheetInput("attr" + key, "number", "0", "0");
      input.min = "-5";
      input.max = "10";
      input.classList.add("play-attribute-input");
      input.title = "Roll " + key + " pool";
      var field = make("div", "field play-attribute-field");
      var rollButton = make("button", "play-attribute-button");
      rollButton.type = "button";
      rollButton.appendChild(make("span", "play-attribute-button__label", key));
      var value = make("strong", "play-attribute-button__value", "0");
      rollButton.appendChild(value);
      rollButton.setAttribute("aria-label", "Roll " + key + " pool");
      rollButton.title = "Roll " + key + " pool";
      rollButton.addEventListener("click", function () { rollAttribute(key); });
      field.appendChild(rollButton);
      field.appendChild(input);
      attributes.appendChild(field);
      attributeButtons.push({ key: key, button: rollButton, value: value, input: input });
    });
    var attributesSection = make("section", "sheet-section play-attributes");
    attributesSection.appendChild(make("h2", "sheet-section__title", "Attributes"));
    attributesSection.appendChild(attributes);
    form.appendChild(attributesSection);

    var conditionSection = make("section", "sheet-section play-condition");
    conditionSection.appendChild(make("h2", "sheet-section__title", "Condition"));
    var conditionGrid = make("div", "sheet-grid sheet-grid--condition");
    var armorSelect = make("select", "input");
    armorSelect.name = "armor";
    [
      ["0", "None"],
      ["1", "Light"],
      ["2", "Medium"],
      ["3", "Natural (3)"],
      ["4", "Heavy / powered"]
    ].forEach(function (entry) {
      var option = make("option", "", entry[1]);
      option.value = entry[0];
      armorSelect.appendChild(option);
    });
    var armorBonusInput = sheetInput("armorBonus", "hidden", "0", "0");
    form.appendChild(armorBonusInput);

    var armorOptionSignature = "";
    function refreshArmorSelect() {
      if (!RULES || !form.elements.armor) return;
      var select = form.elements.armor;
      var options = [{ value: "0", label: "None" }].concat(RULES.armorOptions(currentSelection()));
      if (!options.length) return;
      var signature = options.map(function (option) {
        return option.value + ":" + option.label;
      }).join("|");
      if (signature === armorOptionSignature) return;
      var current = select.value;
      select.replaceChildren();
      options.forEach(function (option) {
        var node = make("option", "", option.label);
        node.value = option.value;
        select.appendChild(node);
      });
      select.value = options.some(function (option) {
        return option.value === current;
      }) ? current : options[0].value;
      armorOptionSignature = signature;
    }

    var fatigueMaxInput = sheetInput("fatigueMax", "hidden", "8", "8");
    fatigueMaxInput.classList.add("play-live-input");
    form.appendChild(fatigueMaxInput);
    var fatigueInput = sheetInput("fatigue", "hidden", "0", "0");
    fatigueInput.classList.add("play-live-input");
    var fatigueField = make("div", "field play-live-field play-fatigue-field");
    fatigueField.appendChild(make("span", "field__label", "Fatigue"));
    var fatigueControl = make("div", "play-fatigue");
    var fatigueUpButton = make("button", "play-fatigue__step play-fatigue__step--up", "▲");
    fatigueUpButton.type = "button";
    fatigueUpButton.setAttribute("aria-label", "Increase Fatigue");
    fatigueUpButton.title = "Increase Fatigue";
    var fatigueValue = make("span", "play-fatigue__value", "0/8");
    fatigueValue.setAttribute("aria-live", "polite");
    var fatigueDownButton = make("button", "play-fatigue__step play-fatigue__step--down", "▼");
    fatigueDownButton.type = "button";
    fatigueDownButton.setAttribute("aria-label", "Decrease Fatigue");
    fatigueDownButton.title = "Decrease Fatigue";
    fatigueControl.appendChild(fatigueUpButton);
    fatigueControl.appendChild(fatigueValue);
    fatigueControl.appendChild(fatigueDownButton);
    fatigueField.appendChild(fatigueControl);
    fatigueField.appendChild(fatigueInput);
    fatigueUpButton.addEventListener("click", function () { changeFatigue(1); });
    fatigueDownButton.addEventListener("click", function () { changeFatigue(-1); });

    var exhaustionSelect = make("select", "input play-exhaustion__select");
    exhaustionSelect.name = "exhaustion";
    exhaustionSelect.setAttribute("aria-label", "Exhaustion stage");
    for (var stageIndex = 0; stageIndex <= 6; stageIndex += 1) {
      var stageOption = make("option", "", String(stageIndex));
      stageOption.value = String(stageIndex);
      exhaustionSelect.appendChild(stageOption);
    }
    exhaustionSelect.value = "0";
    var exhaustionField = sheetField("Exhaustion", exhaustionSelect);
    exhaustionField.classList.add("play-exhaustion-field");
    var exhaustionLabel = exhaustionField.querySelector(".field__label");
    exhaustionLabel.classList.add("play-exhaustion__label");
    exhaustionLabel.tabIndex = 0;
    exhaustionLabel.setAttribute("role", "note");
    exhaustionLabel.setAttribute("aria-describedby", "term-tooltip");

    fatigueField.classList.add("play-condition-field");
    exhaustionField.classList.add("play-condition-field");

    var stressInput = sheetInput("stress", "number", "0", "0");
    var stressField = make("div", "field play-condition-field");
    stressField.appendChild(make("span", "field__label", "Stress"));
    stressField.appendChild(stressInput);

    var defenseInput = sheetInput("defense", "number", "0", "0");
    defenseInput.classList.add("play-derived-input");
    var defenseDisplay = make("strong", "play-derived-value", "0");
    var defenseField = make("div", "field play-condition-field");
    defenseField.appendChild(make("span", "field__label", "Defense"));
    defenseField.appendChild(defenseDisplay);
    defenseField.appendChild(defenseInput);

    var armorField = make("div", "field play-condition-field play-condition-field--armor");
    armorField.appendChild(make("span", "field__label", "Armor"));
    var armorDisplay = make("strong", "play-derived-value play-derived-value--armor", "None");
    armorField.appendChild(armorDisplay);
    armorField.appendChild(armorSelect);

    var thresholdInput = sheetInput("threshold", "number", "0", "0");
    thresholdInput.classList.add("play-derived-input");
    var thresholdDisplay = make("strong", "play-derived-value", "0");
    var thresholdField = make("div", "field play-condition-field play-condition-field--threshold");
    thresholdField.appendChild(make("span", "field__label", "Threshold"));
    thresholdField.appendChild(thresholdDisplay);
    thresholdField.appendChild(thresholdInput);

    [
      fatigueField,
      stressField,
      exhaustionField,
      defenseField,
      armorField,
      thresholdField
    ].forEach(function (field) { conditionGrid.appendChild(field); });
    ["fatigue", "stress"].forEach(function (name) {
      var input = form.elements[name];
      if (!input) return;
      input.classList.add("play-live-input");
      input.parentNode.classList.add("play-live-field");
    });
    conditionSection.appendChild(conditionGrid);
    form.appendChild(conditionSection);

    var SKILL_NAMES = RULES ? RULES.nonCombatSkills.slice() : [
      "Distracting", "Comprehension", "Spiritualism", "Lying", "Medical",
      "Taming", "Parry", "Negotiating", "Chopping", "Stealth",
      "Technology", "Threatening", "Thievery", "Wrestling", "Motivation"
    ];
    var COMBAT_SKILLS = RULES ? RULES.combatSkills : [
      { name: "Melee (Small)", attribute: "MEL" },
      { name: "Melee (Large)", attribute: "MEL" },
      { name: "Guns (Small)", attribute: "BLS" },
      { name: "Guns (Large)", attribute: "BLS" },
      { name: "Archery", attribute: "BLS" }
    ];
    var skillState = {};
    var combatTrainingInputs = [];
    var skillsSection = make("section", "sheet-section play-skills");
    skillsSection.appendChild(make("h2", "sheet-section__title", "Skills"));
    skillsSection.appendChild(make("p", "sheet-note",
      "Most skills can be raised to 2 ranks. Combat training avoids Difficulty with a weapon family."));
    var skillList = make("div", "skill-list");
    SKILL_NAMES.forEach(function (skill) {
      skillState[skill] = 0;
      var row = make("div", "skill-row");
      row.dataset.skill = skill;
      row.appendChild(make("span", "skill-row__name", skill));
      var minus = make("button", "button button--tiny skill-step", "−");
      minus.type = "button";
      var rank = make("strong", "skill-rank", "0");
      var plus = make("button", "button button--tiny skill-step", "+");
      plus.type = "button";
      minus.addEventListener("click", function () { changeSheetSkillRank(skill, skillState[skill] - 1); });
      plus.addEventListener("click", function () { changeSheetSkillRank(skill, skillState[skill] + 1); });
      row.appendChild(minus);
      row.appendChild(rank);
      row.appendChild(plus);
      skillList.appendChild(row);
    });
    skillsSection.appendChild(skillList);

    var combatTrainingList = make("div", "combat-training-list");
    COMBAT_SKILLS.forEach(function (skill) {
      var label = make("label", "combat-training");
      var input = make("input");
      input.type = "checkbox";
      input.value = skill.name;
      input.addEventListener("change", function () {
        syncCombatTrainingDisplay();
        scheduleSave();
        refreshStructuredAbilities();
      });
      label.appendChild(input);
      label.appendChild(make("span", "", skill.name));
      label.appendChild(make("span", "combat-training__attr", skill.attribute));
      combatTrainingList.appendChild(label);
      combatTrainingInputs.push(input);
    });
    skillsSection.appendChild(make("p", "sheet-note", "Combat training"));
    skillsSection.appendChild(combatTrainingList);

    var miscRoll = make("div", "play-misc-roll");
    var miscRollLabel = make("span", "play-misc-roll__label", "Misc roll");
    var miscDiceCount = sheetInput("", "number", "1", "1");
    miscDiceCount.className = "input play-misc-count";
    miscDiceCount.min = "1";
    miscDiceCount.max = "20";
    miscDiceCount.step = "1";
    miscDiceCount.setAttribute("aria-label", "Number of miscellaneous dice");
    var miscDiceSides = sheetInput("", "number", "6", "6");
    miscDiceSides.className = "input play-misc-type";
    miscDiceSides.min = "2";
    miscDiceSides.max = "1000";
    miscDiceSides.step = "1";
    miscDiceSides.setAttribute("aria-label", "Sides on the miscellaneous die");
    var miscRollButton = make("button", "button button--tiny", "Roll");
    miscRollButton.type = "button";
    var miscRollResult = make("span", "play-misc-result", "—");
    miscRollResult.setAttribute("aria-live", "polite");
    miscRollResult.title = "Roll a miscellaneous pool of dice.";
    miscRollButton.addEventListener("click", function () {
      var count = Math.max(1, Math.min(20, Math.floor(Number(miscDiceCount.value) || 1)));
      var sides = Math.max(2, Math.min(1000, Math.floor(Number(miscDiceSides.value) || 6)));
      miscDiceCount.value = String(count);
      miscDiceSides.value = String(sides);
      var rolls = [];
      var total = 0;
      for (var i = 0; i < count; i += 1) {
        var value = 1 + Math.floor(Math.random() * sides);
        rolls.push(value);
        total += value;
      }
      miscRollResult.textContent = count + "d" + sides + " → " +
        rolls.join(" + ") + " = " + total;
      miscRollResult.title = miscRollResult.textContent;
    });
    miscRoll.appendChild(miscRollLabel);
    miscRoll.appendChild(miscDiceCount);
    miscRoll.appendChild(make("span", "play-misc-d", "d"));
    miscRoll.appendChild(miscDiceSides);
    miscRoll.appendChild(miscRollButton);
    miscRoll.appendChild(miscRollResult);
    form.appendChild(skillsSection);
    syncCombatTrainingDisplay();

    var abilityRosterState = { ids: [], skillAbilities: {}, abilityChoices: {} };
    var abilityUses = {};
    var rollModifier = 0;
    var rollModeButtons = [];
    var actionState = { major: 0, minor: 0 };
    var abilityRosterSection = make("section", "sheet-section ability-roster-section play-abilities");
    var abilityHead = make("div", "play-abilities__head");
    abilityHead.appendChild(make("h2", "sheet-section__title", "Abilities"));
    abilityRosterSection.appendChild(abilityHead);
    var abilityRosterEl = make("div", "ability-roster");
    abilityRosterSection.appendChild(abilityRosterEl);
    form.appendChild(abilityRosterSection);

    var weaponsSection = make("section", "sheet-section play-weapons");
    weaponsSection.appendChild(make("h2", "sheet-section__title", "Weapons"));
    var weaponBody = make("div", "play-weapon-list");
    weaponsSection.appendChild(weaponBody);

    var weaponControls = make("div", "sheet-weapon-controls");
    var catalog = RULES && RULES.loadout && RULES.loadout.catalog.length
      ? RULES.loadout.catalog
      : weaponCatalog();
    var catalogSelect = make("select", "input");
    catalog.forEach(function (weapon, index) {
      var option = make("option", "",
        (weapon.builtIn ? "Built-in · " : "") +
        weapon.category + " · " + weapon.name + " · " + weapon.damage);
      option.value = String(index);
      catalogSelect.appendChild(option);
    });
    var addWeaponButton = make("button", "button", "Add weapon from rules");
    addWeaponButton.type = "button";
    weaponControls.appendChild(catalogSelect);
    weaponControls.appendChild(addWeaponButton);
    weaponControls.appendChild(el("a", "button button--ghost", "Weapon rules",
      chapterHref("weapons")));
    var addWeaponDetails = make("details", "play-add");
    addWeaponDetails.appendChild(make("summary", "", "Add weapon"));
    addWeaponDetails.appendChild(weaponControls);
    weaponsSection.appendChild(addWeaponDetails);
    form.appendChild(weaponsSection);

    var inventoryItems = [];
    var mags = {};
    var traitsTaken = [];
    var traitSpentThisDowntime = false;
    var gearSection = make("section", "sheet-section play-gear");
    var gearHead = make("div", "play-gear__head");
    gearHead.appendChild(make("h2", "sheet-section__title", "Inventory"));
    var inventoryMeter = make("span", "play-inventory-meter");
    gearHead.appendChild(inventoryMeter);
    var addInventoryButton = make("button", "button button--tiny play-add-item", "+ Add item");
    addInventoryButton.type = "button";
    addInventoryButton.title = "Add an item, weapon, Mag, or Ration to the inventory.";
    gearHead.appendChild(addInventoryButton);
    gearSection.appendChild(gearHead);
    var inventorySlots = make("div", "play-slot-grid");
    gearSection.appendChild(inventorySlots);
    var inventoryOverflow = make("p", "play-empty play-slot-overflow");
    inventoryOverflow.hidden = true;
    gearSection.appendChild(inventoryOverflow);

    var inventoryManage = make("details", "play-inventory-manage");
    inventoryManage.appendChild(make("summary", "", "Manage inventory"));
    gearSection.appendChild(inventoryManage);
    var bagBonusInput = sheetInput("bagBonus", "number", "0", "0");
    bagBonusInput.min = "0";
    bagBonusInput.max = "5";
    bagBonusInput.className = "input play-bag-bonus";
    bagBonusInput.title = "Extra slots from a larger backpack or Technology upgrade.";
    bagBonusInput.setAttribute("aria-label", "Extra inventory slots from backpack upgrades");
    var bagBonusRow = make("div", "play-bag-row");
    bagBonusRow.appendChild(make("span", "play-bag-label", "Bag +"));
    bagBonusRow.appendChild(bagBonusInput);
    inventoryManage.appendChild(bagBonusRow);
    var inventoryList = make("div", "play-inventory-list");
    inventoryManage.appendChild(inventoryList);
    var magsHead = make("div", "play-mags__head");
    magsHead.appendChild(make("span", "play-mags__title", "Mags"));
    var magTypeSelect = make("select", "input play-mag-type");
    ["Pistol", "Buck", "Rifle", "Flare", "Archery", "Rare", "Misc", "Relevant"].forEach(function (type) {
      var option = make("option", "", type);
      option.value = type;
      magTypeSelect.appendChild(option);
    });
    var addMagButton = make("button", "button button--tiny button--ghost", "Add mag");
    addMagButton.type = "button";
    magsHead.appendChild(magTypeSelect);
    magsHead.appendChild(addMagButton);
    inventoryManage.appendChild(magsHead);
    var magsList = make("div", "play-mags-list");
    inventoryManage.appendChild(magsList);
    gearSection.classList.add("play-gear", "play-gear--structured");

    var notesSection = make("section", "sheet-section play-notes");
    notesSection.appendChild(make("h2", "sheet-section__title", "Notes"));
    notesSection.appendChild(sheetTextarea("notes", 5, "Debts, wounds, promises"));
    form.appendChild(notesSection);

    var undoButton = make("button", "button button--tiny button--ghost", "Undo");
    undoButton.type = "button";
    undoButton.disabled = true;
    undoButton.title = "Undo the last sheet change (Ctrl/Cmd+Z)";
    var redoButton = make("button", "button button--tiny button--ghost", "Redo");
    redoButton.type = "button";
    redoButton.disabled = true;
    redoButton.title = "Redo the last undone change (Ctrl/Cmd+Shift+Z)";
    var newCharacterButton = make("button", "button button--tiny button--ghost", "New cartographer");
    newCharacterButton.type = "button";
    var editButton = make("button", "button button--tiny button--ghost", "Edit");
    editButton.type = "button";
    editButton.title = "Unlock identity and automatic choices for correction.";
    editButton.setAttribute("aria-pressed", "false");
    var saveButton = make("button", "button button--tiny", "Save");
    saveButton.type = "button";
    var exportButton = make("button", "button button--tiny button--ghost", "Export JSON");
    exportButton.type = "button";
    var importLabel = make("label", "button button--tiny button--ghost", "Import JSON");
    importLabel.tabIndex = 0;
    importLabel.setAttribute("role", "button");
    var importInput = sheetInput("import", "file");
    importInput.accept = "application/json,.json";
    importInput.hidden = true;
    importLabel.appendChild(importInput);
    importLabel.addEventListener("keydown", function (event) {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      importInput.click();
    });
    var printButton = make("button", "button button--tiny button--ghost", "Print");
    printButton.type = "button";
    printButton.setAttribute("data-print", "");
    printButton.addEventListener("click", function () { window.print(); });
    var resetUsesButton = make("button", "button button--tiny button--ghost", "Reset ability uses");
    resetUsesButton.type = "button";
    resetUsesButton.title = "Reset Rest and cycle ability counters without changing Fatigue or Stress.";
    var clearButton = make("button", "button button--tiny button--danger", "Clear sheet");
    clearButton.type = "button";

    var moreMenu = make("details", "play-more");
    var moreSummary = make("summary", "play-more__summary", "⋯");
    moreSummary.setAttribute("aria-label", "More sheet actions");
    moreSummary.title = "More sheet actions";
    moreMenu.appendChild(moreSummary);
    var moreList = make("div", "play-more__list");
    [newCharacterButton, exportButton, importLabel, printButton, resetUsesButton, clearButton]
      .forEach(function (button) {
        button.classList.add("play-more__item");
        moreList.appendChild(button);
      });
    moreMenu.appendChild(moreList);
    moreMenu.addEventListener("click", function (event) {
      if (event.target.closest("button")) moreMenu.open = false;
    });
    moreMenu.addEventListener("toggle", function () {
      if (!moreMenu.open) return;
      window.requestAnimationFrame(function () {
        var first = moreList.querySelector("button, label");
        if (first) first.focus();
      });
    });
    moreMenu.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        event.preventDefault();
        moreMenu.open = false;
        moreSummary.focus();
      }
    });

    [undoButton, redoButton, editButton, saveButton, moreMenu]
      .forEach(function (button) {
        toolbarActions.appendChild(button);
      });

    var statsWrap = make("section", "play-stats");
    var statsHead = make("div", "play-stats__head");
    statsHead.appendChild(make("h2", "sheet-section__title", "Attributes & condition"));
    var statsMeta = make("div", "play-stats__meta");
    var renownField = make("span", "play-renown");
    renownField.appendChild(make("span", "play-renown__label", "Renown"));
    var renownMinus = make("button", "button button--tiny skill-step", "−");
    renownMinus.type = "button";
    renownMinus.setAttribute("aria-label", "Decrease Renown by one");
    var renownInput = sheetInput("renown", "number", "0", "0");
    renownInput.className = "input play-renown__input";
    renownInput.min = "0";
    renownInput.step = "1";
    renownInput.title = "Renown is earned from sessions, objectives, and enemies. " +
      "Spend it on Traits in a Safe Zone during Downtime. Each Trait lists its " +
      "Renown cost and prerequisites; only one Trait can be unlocked per Downtime.";
    renownInput.setAttribute("aria-label", "Renown available");
    var renownPlus = make("button", "button button--tiny skill-step", "+");
    renownPlus.type = "button";
    renownPlus.setAttribute("aria-label", "Increase Renown by one");
    renownMinus.addEventListener("click", function () {
      renownInput.value = String(Math.max(0, (Number(renownInput.value) || 0) - 1));
      renderTraits();
      scheduleSave();
      recordHistory();
    });
    renownPlus.addEventListener("click", function () {
      renownInput.value = String(Math.max(0, (Number(renownInput.value) || 0) + 1));
      renderTraits();
      scheduleSave();
      recordHistory();
    });
    renownInput.addEventListener("input", renderTraits);
    renownField.appendChild(renownMinus);
    renownField.appendChild(renownInput);
    renownField.appendChild(renownPlus);
    statsMeta.appendChild(renownField);

    var rollMode = make("div", "play-roll-mode");
    rollMode.setAttribute("role", "group");
    rollMode.setAttribute("aria-label", "Roll modifier");
    rollMode.appendChild(make("span", "play-roll-mode__label", "Roll"));
    [
      [-1, "Difficulty", "Remove one d6 from the next check or Strike."],
      [0, "Normal", "Roll the normal pool."],
      [1, "Ease", "Add one d6 to the next check or Strike."]
    ].forEach(function (entry) {
      var button = make("button", "play-roll-mode__button", entry[1]);
      button.type = "button";
      button.dataset.modifier = String(entry[0]);
      button.title = entry[2];
      button.setAttribute("aria-label", entry[1] + " roll: " + entry[2]);
      button.addEventListener("click", function () {
        setRollModifier(Number(button.dataset.modifier));
      });
      rollModeButtons.push(button);
      rollMode.appendChild(button);
    });
    statsMeta.appendChild(rollMode);

    var attributeRollResult = make("span", "play-attribute-result", "Choose a stat to roll");
    attributeRollResult.setAttribute("aria-live", "polite");
    attributeRollResult.title = "Choose Difficulty or Ease, then click BOD, AGL, SOL, WIT, MEL, or BLS.";
    statsMeta.appendChild(attributeRollResult);
    statsHead.appendChild(statsMeta);
    statsWrap.appendChild(statsHead);
    setRollModifier(0);
    var statsGrid = make("div", "play-stats__grid");
    statsGrid.appendChild(attributesSection);
    statsGrid.appendChild(conditionSection);
    statsWrap.appendChild(statsGrid);

    var actionBar = make("div", "play-turn");
    actionBar.title = "A character can take one Major Action or two Minor Actions per turn.";
    actionBar.appendChild(make("span", "play-turn__label", "Turn"));
    var actionTrackers = {};
    [
      ["major", "Major", 1],
      ["minor", "Minor", 2]
    ].forEach(function (entry) {
      var group = make("span", "play-turn__group");
      group.appendChild(make("span", "play-turn__name", entry[1]));
      var pips = make("span", "play-turn__pips");
      pips.dataset.kind = entry[0];
      var count = make("span", "play-turn__count");
      group.appendChild(pips);
      group.appendChild(count);
      actionBar.appendChild(group);
      actionTrackers[entry[0]] = { pips: pips, count: count, max: entry[2] };
    });
    var restButton = make("button", "button button--tiny", "Rest");
    restButton.type = "button";
    restButton.title = "Rest: spend 1 Ration, recover 3 + BOD Fatigue per hour, and lose 1 Stress per hour.";
    var downtimeButton = make("button", "button button--tiny button--ghost", "Downtime");
    downtimeButton.type = "button";
    downtimeButton.title = "Complete a Safe Zone Downtime: restore maximum Fatigue, clear Stress, reduce exhaustion by one stage, reset once-per-cycle abilities, and allow one new Trait.";
    var resetTurnButton = make("button", "button button--tiny button--ghost", "Reset Turn");
    resetTurnButton.type = "button";
    resetTurnButton.title = "Clear used Major and Minor Actions.";
    resetTurnButton.addEventListener("click", function () {
      actionState = { major: 0, minor: 0 };
      renderActionTrackers();
      scheduleSave();
      recordHistory();
      setStatus("Turn actions reset.", "ok");
    });
    var turnActions = make("div", "play-turn__actions");
    turnActions.appendChild(restButton);
    turnActions.appendChild(downtimeButton);
    turnActions.appendChild(resetTurnButton);
    actionBar.appendChild(turnActions);
    statsWrap.appendChild(actionBar);

    var playTools = make("div", "play-table-tools");
    playTools.appendChild(miscRoll);
    statsWrap.appendChild(playTools);

    exhaustionSelect.addEventListener("change", function () {
      syncExhaustion();
      scheduleSave();
    });
    ["mouseenter", "focus"].forEach(function (eventName) {
      exhaustionLabel.addEventListener(eventName, function () {
        showTermTooltip(exhaustionLabel);
      });
    });
    ["mouseleave", "blur"].forEach(function (eventName) {
      exhaustionLabel.addEventListener(eventName, hideTermTooltip);
    });
    document.addEventListener("scroll", hideTermTooltip, true);
    window.addEventListener("scroll", hideTermTooltip, { passive: true });
    window.addEventListener("resize", hideTermTooltip);

    form.appendChild(statsWrap);

    var traitsPanel = make("section", "sheet-section play-traits");
    var traitsHead = make("div", "play-traits__head");
    traitsHead.appendChild(make("h2", "sheet-section__title", "Traits"));
    traitsPanel.appendChild(traitsHead);
    var traitStatus = make("p", "play-traits__status");
    traitStatus.setAttribute("aria-live", "polite");
    traitsPanel.appendChild(traitStatus);
    var traitsList = make("div", "play-traits__list");
    traitsPanel.appendChild(traitsList);
    var unlockTraitButton = make("button", "button button--tiny", "Unlock Trait");
    unlockTraitButton.type = "button";
    unlockTraitButton.title = "Spend Renown on a Trait during a Safe Zone Downtime.";
    unlockTraitButton.addEventListener("click", openTraitDialog);
    traitsPanel.appendChild(unlockTraitButton);

    var sideColumn = make("div", "play-side");
    sideColumn.appendChild(traitsPanel);
    sideColumn.appendChild(weaponsSection);

    var reference = make("aside", "sheet-reference play-reference__archetype");

    var derivedPanel = make("section", "sheet-utils sheet-derived");
    derivedPanel.appendChild(make("h2", "sheet-section__title", "Derived"));
    var derivedGrid = make("div", "derived-grid");
    var derivedFatigue = make("div", "derived-item");
    var derivedDefense = make("div", "derived-item");
    var derivedArmor = make("div", "derived-item");
    var derivedStress = make("div", "derived-item");
    derivedGrid.appendChild(derivedFatigue);
    derivedGrid.appendChild(derivedDefense);
    derivedGrid.appendChild(derivedArmor);
    derivedGrid.appendChild(derivedStress);
    derivedPanel.appendChild(derivedGrid);

    var referenceDetails = make("details", "play-reference");
    referenceDetails.appendChild(make("summary", "play-reference__summary",
      "Reference, derived & printable"));
    var referenceBody = make("div", "play-reference__body");
    [reference, derivedPanel, sheetMedia]
      .forEach(function (section) {
        referenceBody.appendChild(section);
      });
    referenceDetails.appendChild(referenceBody);
    form.appendChild(referenceDetails);
    form.appendChild(sideColumn);


    function attrValue(key) {
      var input = form.elements["attr" + key];
      var value = input ? Number(input.value) : 0;
      return isFinite(value) ? value : 0;
    }

    function rollPool(count) {
      var total = Math.max(0, Math.min(20, Math.floor(Number(count) || 0)));
      var rolls = [];
      var successes = 0;
      var crits = 0;
      for (var i = 0; i < total; i += 1) {
        var value = dice(1, 6);
        rolls.push(value);
        if (value >= 4) successes += 1;
        if (value === 6) crits += 1;
      }
      return { dice: rolls, successes: successes, crits: crits };
    }

    function modifierName(modifier) {
      if (modifier > 0) return "Ease +1d6";
      if (modifier < 0) return "Difficulty −1d6";
      return "Normal";
    }

    function poolWithModifier(base, modifier) {
      return Math.max(0, Math.min(20, Math.floor(Number(base) || 0) + (Number(modifier) || 0)));
    }

    function setRollModifier(value) {
      rollModifier = value > 0 ? 1 : value < 0 ? -1 : 0;
      rollModeButtons.forEach(function (button) {
        var active = Number(button.dataset.modifier) === rollModifier;
        button.classList.toggle("is-active", active);
        button.setAttribute("aria-pressed", active ? "true" : "false");
      });
      if (attributeRollResult) {
        attributeRollResult.textContent = rollModifier
          ? modifierName(rollModifier) + " armed — choose a stat or Strike"
          : "Choose a stat to roll";
        attributeRollResult.title = rollModifier
          ? modifierName(rollModifier) + " applies to the next attribute roll or melee Strike, then resets."
          : "Choose Difficulty or Ease, then click BOD, AGL, SOL, WIT, MEL, or BLS.";
      }
    }

    function consumeRollModifier() {
      var modifier = rollModifier;
      if (modifier) setRollModifier(0);
      return modifier;
    }

    function rollAttribute(key) {
      var base = Math.max(0, Math.floor(attrValue(key)));
      var modifier = consumeRollModifier();
      var pool = poolWithModifier(base, modifier);
      var rolled = rollPool(pool);
      if (!attributeRollResult) return;
      var text = key + " " + base + "d6";
      if (modifier > 0) text += " +1d6 Ease";
      else if (modifier < 0) text += " −1d6 Difficulty";
      text += " → " + pool + "d6";
      text += pool
        ? " → " + rolled.dice.join(" ") + " · " + rolled.successes + " success" +
          (rolled.successes === 1 ? "" : "es") + ", " + rolled.crits + " crit" +
          (rolled.crits === 1 ? "" : "s") + "."
        : " · no dice — 0 successes.";
      attributeRollResult.textContent = text;
      attributeRollResult.title = text;
    }

    function identityDisplayValue(input) {
      var value = String(input.value || "").trim();
      if (!value) return "—";
      if (input.tagName === "SELECT" && input.name !== "reason") {
        return input.options[input.selectedIndex]
          ? input.options[input.selectedIndex].textContent.trim()
          : value;
      }
      return value;
    }

    function syncIdentityDisplay() {
      identityDisplays.forEach(function (entry) {
        var value = identityDisplayValue(entry.input);
        entry.display.textContent = value;
        entry.display.title = value === "—" ? "" : value;
      });
      syncOriginVisibility();
    }

    function syncOriginVisibility() {
      if (!originSelect) return;
      var field = originSelect.closest(".field");
      if (!field) return;
      var mutation = RULES ? RULES.getMutation(mutationSelect.value) : null;
      var skip = !!(mutation && mutation.rules && mutation.rules.skipsOrigin);
      field.hidden = skip;
    }

    function syncAttributeButtons() {
      attributeButtons.forEach(function (entry) {
        var value = attrValue(entry.key);
        entry.value.textContent = String(value);
        entry.button.setAttribute("aria-label",
          "Roll " + entry.key + " pool: " + value + "d6");
      });
    }

    function exhaustionEffectText(stage) {
      if (!stage) return "No exhaustion.";
      var entry = ((BOOK.dm && BOOK.dm.exhaustion) || []).find(function (candidate) {
        return Number(candidate.stage) === Number(stage);
      });
      return entry
        ? "Stage " + stage + ": " + entry.text
        : "Stage " + stage + " exhaustion.";
    }

    function syncExhaustion() {
      if (!exhaustionSelect || !exhaustionLabel) return;
      var text = exhaustionEffectText(Number(exhaustionSelect.value) || 0);
      exhaustionLabel.setAttribute("data-tip", text);
      exhaustionLabel.setAttribute("aria-label", "Exhaustion: " + text);
      exhaustionLabel.title = text;
      exhaustionSelect.title = text;
    }

    function syncFatigueControl() {
      if (!form.elements.fatigue || !form.elements.fatigueMax) return;
      var max = Math.max(0, Number(form.elements.fatigueMax.value) || 0);
      var current = Number(form.elements.fatigue.value);
      if (!isFinite(current)) current = 0;
      current = Math.max(0, Math.min(max, current));
      if (form.elements.fatigue.value !== String(current)) {
        form.elements.fatigue.value = String(current);
      }
      if (fatigueValue) fatigueValue.textContent = current + "/" + max;
      if (fatigueUpButton) fatigueUpButton.disabled = current >= max;
      if (fatigueDownButton) fatigueDownButton.disabled = current <= 0;
    }

    function changeFatigue(delta) {
      if (!form.elements.fatigue || !form.elements.fatigueMax) return;
      var max = Math.max(0, Number(form.elements.fatigueMax.value) || 0);
      var current = Math.max(0, Math.min(max, Number(form.elements.fatigue.value) || 0));
      var next = Math.max(0, Math.min(max, current + (Number(delta) || 0)));
      if (next === current) {
        syncFatigueControl();
        return;
      }
      form.elements.fatigue.value = String(next);
      syncFatigueControl();
      scheduleSave();
      recordHistory();
    }

    function renderActionTrackers() {
      ["major", "minor"].forEach(function (kind) {
        var tracker = actionTrackers[kind];
        if (!tracker) return;
        var used = Math.max(0, Math.min(tracker.max, Number(actionState[kind]) || 0));
        actionState[kind] = used;
        var otherUsed = Number(actionState[kind === "major" ? "minor" : "major"]) || 0;
        tracker.pips.replaceChildren();
        for (var i = 0; i < tracker.max; i += 1) {
          (function (index) {
            var isUsed = index < used;
            var pip = make("button", "play-action-pip" + (isUsed ? " is-used" : ""),
              isUsed ? "●" : "○");
            pip.type = "button";
            pip.setAttribute("aria-label",
              (isUsed ? "Clear used " : "Use ") + (kind === "major" ? "Major" : "Minor") +
              " action" + (tracker.max > 1 ? " " + (index + 1) : ""));
            pip.setAttribute("aria-pressed", isUsed ? "true" : "false");
            pip.disabled = otherUsed > 0;
            pip.title = otherUsed > 0
              ? "Reset turn before taking a " + (kind === "major" ? "Major" : "Minor") + " action."
              : (isUsed ? "Clear this used action" : "Mark this action used");
            pip.addEventListener("click", function () {
              var current = Number(actionState[kind]) || 0;
              var next = current > index ? index : index + 1;
              if (next > current) {
                var otherKind = kind === "major" ? "minor" : "major";
                if ((Number(actionState[otherKind]) || 0) > 0) {
                  setStatus("Reset turn before taking a " +
                    (kind === "major" ? "Major" : "Minor") + " action.", "error");
                  return;
                }
              }
              actionState[kind] = next;
              renderActionTrackers();
              scheduleSave();
              recordHistory();
            });
            tracker.pips.appendChild(pip);
          })(i);
        }
        tracker.count.textContent = used + "/" + tracker.max;
      });
    }

    function traitAvailability(entry) {
      if (!RULES || !RULES.traitAvailability) return { ok: true, issues: [] };
      return RULES.traitAvailability(entry, {
        renown: renownInput.value,
        attributes: currentAttributes(),
        skills: skillState,
        combatTraining: collectCombatTraining(),
        traitsTaken: traitsTaken,
        traitSpentThisDowntime: traitSpentThisDowntime
      });
    }

    function renderTraits() {
      if (!traitsList) return;
      traitsList.replaceChildren();
      var sourceTraits = [];
      if (RULES) {
        [
          ["Mutation", RULES.getMutation(mutationSelect.value)],
          ["Origin", RULES.getOrigin(originSelect.value)]
        ].forEach(function (source) {
          var entry = source[1];
          (entry && entry.traits ? entry.traits : []).forEach(function (trait) {
            var name = typeof trait === "string" ? trait : (trait && trait.name);
            if (name) sourceTraits.push({ name: name, source: source[0] });
          });
        });
      }
      if (!traitsTaken.length && !sourceTraits.length) {
        traitsList.appendChild(make("p", "play-empty", "No Traits unlocked."));
      }
      traitsTaken.forEach(function (taken) {
        var item = make("div", "play-trait");
        item.appendChild(make("span", "play-trait__name", taken.name));
        item.appendChild(make("span", "play-trait__cost", taken.cost + " Renown"));
        traitsList.appendChild(item);
      });
      if (sourceTraits.length) {
        var sourceBlock = make("details", "play-traits__source");
        sourceBlock.appendChild(make("summary", "play-traits__source-title",
          "Source traits · " + sourceTraits.length));
        var sourceList = make("div", "play-traits__source-list");
        sourceTraits.forEach(function (trait) {
          var row = make("div", "play-trait play-trait--source");
          row.appendChild(make("span", "play-trait__name", trait.name));
          row.appendChild(make("span", "play-trait__cost", trait.source));
          sourceList.appendChild(row);
        });
        sourceBlock.appendChild(sourceList);
        traitsList.appendChild(sourceBlock);
      }
      var available = Math.max(0, Number(renownInput.value) || 0);
      if (traitSpentThisDowntime) {
        traitStatus.textContent =
          "Trait unlocked this Downtime. Complete a Downtime to unlock another.";
        traitStatus.dataset.kind = "warn";
      } else {
        traitStatus.textContent = "One Trait may be unlocked each Downtime · " +
          available + " Renown available.";
        traitStatus.dataset.kind = "";
      }
      unlockTraitButton.title = traitSpentThisDowntime
        ? "Complete a Downtime before unlocking another Trait."
        : "Spend Renown on a Trait during a Safe Zone Downtime.";
    }

    function unlockTrait(entry, close) {
      var availability = traitAvailability(entry);
      if (!availability.ok) {
        setStatus(availability.issues[0], "error");
        return;
      }
      var available = Math.max(0, Number(renownInput.value) || 0);
      renownInput.value = String(Math.max(0, available - entry.cost));
      traitsTaken.push({
        id: entry.id,
        name: entry.name,
        baseName: entry.baseName,
        rank: entry.rank,
        cost: entry.cost,
        isPath: entry.isPath
      });
      traitSpentThisDowntime = true;
      renderTraits();
      refreshStructuredAbilities();
      scheduleSave();
      recordHistory();
      setStatus("Unlocked " + entry.name + " for " + entry.cost + " Renown. " +
        (Number(renownInput.value) || 0) + " Renown left.", "ok");
      close();
    }

    function openTraitDialog() {
      openSheetModal("Unlock Traits", function (body, close) {
        var panel = body.parentNode;
        if (panel) panel.classList.add("sheet-modal__panel--wide");
        var available = Math.max(0, Number(renownInput.value) || 0);
        body.appendChild(make("p", "sheet-modal__lead",
          "Traits cost the Renown shown in their requirements. " +
          "You can unlock one Trait each Downtime. " +
          available + " Renown available."));
        if (traitSpentThisDowntime) {
          body.appendChild(make("p", "sheet-modal__lead",
            "A Trait was already unlocked this Downtime. Complete a Downtime before unlocking another."));
        }
        var list = make("div", "trait-options");
        sheetTraitCatalog().forEach(function (entry) {
          var availability = traitAvailability(entry);
          var card = make("article", "trait-option" + (availability.ok ? "" : " is-locked"));
          var head = make("div", "trait-option__head");
          head.appendChild(make("strong", "trait-option__name", entry.name));
          head.appendChild(make("span", "chip", entry.cost + " Renown"));
          var unlock = make("button", "button button--tiny", "Unlock");
          unlock.type = "button";
          unlock.disabled = !availability.ok;
          unlock.title = availability.ok
            ? "Spend " + entry.cost + " Renown to unlock " + entry.name + "."
            : availability.issues.join(" ");
          unlock.addEventListener("click", function () {
            unlockTrait(entry, close);
          });
          head.appendChild(unlock);
          card.appendChild(head);
          card.appendChild(make("p", "trait-option__req",
            "Requirements: " + entry.requirements));
          if (!availability.ok) {
            card.appendChild(make("p", "trait-option__issues",
              availability.issues.join(" ")));
          }
          var hasEffect = entry.description ||
            (entry.details && entry.details.length) ||
            (entry.abilities && entry.abilities.length);
          if (hasEffect) {
            var details = make("details", "trait-option__details");
            details.appendChild(make("summary", "", "Effect"));
            if (entry.description) {
              details.appendChild(makeRich("p", "trait-option__effect", entry.description));
            }
            (entry.details || []).forEach(function (detail) {
              if (!detail.text) return;
              details.appendChild(makeRich("p", "trait-option__effect",
                (detail.type === "li" ? "• " : "") + detail.text));
            });
            (entry.abilities || []).forEach(function (ability) {
              details.appendChild(makeRich("p", "trait-option__effect",
                (ability.displayName || ability.name) + " (" +
                (ability.type || "Ability") + "): " +
                (ability.description || ability.summary || "")));
            });
            card.appendChild(details);
          }
          list.appendChild(card);
        });
        body.appendChild(list);
      });
    }

    function renderDerived() {
      refreshArmorSelect();
      syncIdentityDisplay();
      syncAttributeButtons();
      syncExhaustion();
      renderActionTrackers();
      renderTraits();
      var archetype = archetypeBySlug.get(archetypeSelect.value);
      var fatigue = archetypeFatigue(archetype, attrValue("BOD"));
      derivedFatigue.replaceChildren(
        make("span", "derived-item__label", "Fatigue max"),
        make("strong", "derived-item__value", fatigue === null ? "—" : String(fatigue))
      );
      var armorValue = Number(form.elements.armor.value) || 0;
      var armorBonus = form.elements.armorBonus
        ? Number(form.elements.armorBonus.value) || 0
        : 0;
      var totalArmor = armorValue + armorBonus;
      if (form.elements.armor) {
        form.elements.armor.title = "Armor adds to Defense. Medium requires BOD 1; " +
          "Heavy requires BOD 2 and always grants Difficulty on AGL rolls.";
      }
      if (armorDisplay) {
        var armorOption = form.elements.armor && form.elements.armor.selectedOptions
          ? form.elements.armor.selectedOptions[0]
          : null;
        armorDisplay.textContent = armorOption ? armorOption.textContent : "None";
        armorDisplay.title = armorOption && armorOption.textContent !== "None"
          ? armorOption.textContent + " · total Armor " + totalArmor
          : "No body armor.";
      }
      var mutation = RULES ? RULES.getMutation(mutationSelect.value) : null;
      var poweredArmor = mutation && mutation.rules.builtInPoweredArmor;
      var heavyWithoutAgility = armorValue === 4 && !poweredArmor;
      var defense = (heavyWithoutAgility ? 0 : attrValue("AGL")) + armorValue + armorBonus;
      if (form.elements.defense) form.elements.defense.value = String(defense);
      if (defenseDisplay) {
        defenseDisplay.textContent = String(defense);
        defenseDisplay.title = "AGL " + (heavyWithoutAgility ? "suppressed by heavy armor" : attrValue("AGL")) +
          " + Armor " + totalArmor + " = " + defense + ".";
      }
      derivedDefense.replaceChildren(
        make("span", "derived-item__label", "Defense"),
        make("strong", "derived-item__value", String(defense))
      );
      derivedArmor.replaceChildren(
        make("span", "derived-item__label", "Armor"),
        make("strong", "derived-item__value", String(armorValue + armorBonus))
      );
      var originEntry = RULES ? RULES.getOrigin(originSelect.value) : null;
      var stressBonus = originEntry && originEntry.rules.stressThresholdBonus
        ? originEntry.rules.stressThresholdBonus
        : 0;
      var stress = attrValue("WIT") + attrValue("SOL") + stressBonus;
      if (form.elements.threshold) form.elements.threshold.value = String(stress);
      if (thresholdDisplay) {
        thresholdDisplay.textContent = String(stress);
        thresholdDisplay.title = "WIT " + attrValue("WIT") + " + SOL " + attrValue("SOL") +
          (stressBonus ? " + Origin " + stressBonus : "") + " = " + stress + ".";
      }
      derivedStress.replaceChildren(
        make("span", "derived-item__label", "Stress threshold"),
        make("strong", "derived-item__value", String(stress))
      );
      renderWeaponCalcs();
      renderWeaponAmmo();
      updateInventoryMeter();
      clampFatigue();
    }

    function clampFatigue() {
      var input = form.elements.fatigue;
      var maxInput = form.elements.fatigueMax;
      if (!input) return;
      var max = Number(maxInput && maxInput.value);
      if (!isFinite(max) || max < 0) max = 0;
      input.min = "0";
      input.max = String(max);
      var value = Number(input.value);
      if (!isFinite(value)) value = 0;
      var clamped = Math.max(0, Math.min(max, value));
      if (String(clamped) !== input.value) input.value = String(clamped);
      syncFatigueControl();
    }

    function currentAttributes() {
      var attributes = {};
      ATTR_KEYS.forEach(function (key) {
        attributes[key] = attrValue(key);
      });
      return attributes;
    }

    function renderWeaponCalcs() {
      if (!weaponBody || !RULES) return;
      weaponBody.querySelectorAll(".weapon-row").forEach(function (row) {
        var damage = row.querySelector('[data-field="damage"]');
        var calc = row.querySelector(".weapon-calc");
        if (!damage || !calc) return;
        var result = RULES.evaluateWeaponDamage(damage.value, currentAttributes(), {
          tags: row.dataset.tags || ""
        });
        calc.textContent = result.summary || "—";
        calc.title = result.variable
          ? "Variable Hits or damage; roll at the table."
          : "Live damage from current attributes: " + result.summary + ".";
      });
    }

    function openSheetModal(titleText, buildBody) {
      var previous = document.activeElement;
      var modal = make("div", "sheet-modal");
      var panel = make("section", "sheet-modal__panel");
      panel.setAttribute("role", "dialog");
      panel.setAttribute("aria-modal", "true");
      panel.setAttribute("aria-labelledby", "sheet-modal-title");
      var head = make("div", "sheet-modal__head");
      var title = make("h2", "sheet-modal__title", titleText);
      title.id = "sheet-modal-title";
      var closeButton = make("button", "sheet-modal__close", "×");
      closeButton.type = "button";
      closeButton.setAttribute("aria-label", "Close dialog");
      head.appendChild(title);
      head.appendChild(closeButton);
      panel.appendChild(head);
      var body = make("div", "sheet-modal__body");
      panel.appendChild(body);
      modal.appendChild(panel);

      function close() {
        if (!modal.parentNode) return;
        modal.parentNode.removeChild(modal);
        document.removeEventListener("keydown", onKey);
        if (previous && previous.focus) previous.focus();
      }

      function onKey(event) {
        if (event.key === "Escape") {
          event.preventDefault();
          close();
        }
      }

      closeButton.addEventListener("click", close);
      modal.addEventListener("mousedown", function (event) {
        if (event.target === modal) close();
      });
      document.addEventListener("keydown", onKey);
      document.body.appendChild(modal);
      buildBody(body, close);
      var first = body.querySelector("button, input, select, textarea");
      (first || closeButton).focus();
      return { close: close, panel: panel };
    }

    function chooseSkillAbility(skill, onChoose) {
      var entry = RULES ? RULES.getSkill(skill) : null;
      var abilities = entry && entry.abilities ? entry.abilities.slice() : [];
      if (!abilities.length) {
        onChoose("");
        return;
      }
      if (abilities.length === 1) {
        onChoose(abilities[0].id);
        return;
      }
      openSheetModal("Choose a " + skill + " ability", function (body, close) {
        body.appendChild(make("p", "sheet-modal__lead",
          "Rank 1 of " + skill + " grants one of its two abilities. " +
          "Rank 2 will add the other automatically."));
        var list = make("div", "sheet-modal__choices");
        abilities.forEach(function (ability) {
          var button = make("button", "sheet-modal__ability");
          button.type = "button";
          var top = make("span", "sheet-modal__ability-top");
          top.appendChild(make("strong", "", ability.displayName || ability.name));
          top.appendChild(make("span", "chip chip--type", ability.type || "Ability"));
          button.appendChild(top);
          button.appendChild(make("span", "sheet-modal__ability-text",
            ability.description || ability.summary || ""));
          button.addEventListener("click", function () {
            close();
            onChoose(ability.id);
          });
          list.appendChild(button);
        });
        body.appendChild(list);
        var footer = make("div", "sheet-modal__actions");
        var cancel = make("button", "button button--tiny button--ghost", "Cancel");
        cancel.type = "button";
        cancel.addEventListener("click", close);
        footer.appendChild(cancel);
        body.appendChild(footer);
      });
    }

    function otherSkillAbilityId(skill, chosen) {
      var entry = RULES ? RULES.getSkill(skill) : null;
      if (!entry || !entry.abilities) return "";
      var used = chosen || [];
      var other = entry.abilities.find(function (ability) {
        return used.indexOf(ability.id) === -1;
      });
      return other ? other.id : "";
    }

    function changeSheetSkillRank(skill, next) {
      var current = skillState[skill] || 0;
      var target = Math.max(autoSkillMinimum(skill), Math.min(2, Number(next) || 0));
      if (target === current) return;
      if (target > current && current === 0) {
        chooseSkillAbility(skill, function (abilityId) {
          if (!abilityId) return;
          abilityRosterState.skillAbilities[skill] = [abilityId];
          setSkillRank(skill, 1);
          recordHistory();
        });
        return;
      }
      if (target > current && current === 1) {
        var chosen = (abilityRosterState.skillAbilities[skill] || []).slice();
        if (!chosen.length) {
          chooseSkillAbility(skill, function (abilityId) {
            if (!abilityId) return;
            var other = otherSkillAbilityId(skill, [abilityId]);
            abilityRosterState.skillAbilities[skill] = [abilityId];
            if (other) abilityRosterState.skillAbilities[skill].push(other);
            setSkillRank(skill, 2);
            recordHistory();
          });
          return;
        }
        var other = otherSkillAbilityId(skill, chosen);
        if (other) chosen.push(other);
        abilityRosterState.skillAbilities[skill] = chosen.slice(0, 2);
        setSkillRank(skill, 2);
        recordHistory();
        return;
      }
      setSkillRank(skill, target);
      recordHistory();
    }

    function weaponIsMelee(weapon) {
      var entry = catalog.find(function (candidate) {
        return candidate.name === weapon.name;
      }) || {};
      var skill = String(weapon.skill || entry.skill || "").toUpperCase();
      if (skill === "BLS") return false;
      if (skill === "MEL") return true;
      var category = String(weapon.category || entry.category || "");
      if (/melee/i.test(category)) return true;
      if (/pistol|buck|rifle|flare|archery|rare|misc|built-in/i.test(category)) return false;
      return !(weapon.ammoType || entry.magType);
    }

    function rollWeaponStrike(weapon) {
      var base = Math.max(0, Math.floor(attrValue("MEL")));
      var modifier = consumeRollModifier();
      var pool = poolWithModifier(base, modifier);
      var rolled = rollPool(pool);
      var attributes = currentAttributes();
      var damage = RULES
        ? RULES.evaluateWeaponDamage(weapon.damage, attributes, weapon)
        : null;
      var maxHits = damage && damage.hits !== null && damage.hits !== undefined
        ? Number(damage.hits)
        : null;
      var hits = maxHits === null ? rolled.successes : Math.min(rolled.successes, maxHits);
      var text = "MEL " + base + "d6";
      if (modifier > 0) text += " +1d6 Ease";
      else if (modifier < 0) text += " −1d6 Difficulty";
      text += " → " + pool + "d6";
      text += pool ? " → " + rolled.dice.join(" ") : " (no dice)";
      text += " · " + hits + " Hit" + (hits === 1 ? "" : "s");
      if (maxHits !== null) text += " (max " + maxHits + ")";
      if (rolled.crits) {
        text += " · " + rolled.crits + " crit" + (rolled.crits === 1 ? "" : "s");
      }
      if (damage && damage.perHit !== null && hits > 0) {
        text += " · " + damage.perHit + " × " + hits + " = " + (damage.perHit * hits) +
          (damage.damageType ? " " + damage.damageType : "");
      }
      return text;
    }

    function renderWeaponAmmo() {
      if (!weaponBody || !RULES) return;
      weaponBody.querySelectorAll(".weapon-row").forEach(function (row) {
        var host = row.querySelector(".weapon-row__ammo");
        if (!host) return;
        host.replaceChildren();
        var weapon = weaponFromRow(row);
        if (weaponIsMelee(weapon)) {
          host.hidden = false;
          var strikeLine = make("div", "weapon-strike");
          var strike = make("button", "button button--tiny", "Strike");
          strike.type = "button";
          strike.title = "Roll a melee attack: MEL d6 pool; 4–6 = Hit, 6 = crit. " +
            "Hits are capped by the weapon's maximum Hits; damage uses your current attributes.";
          var strikeTitle = "MEL " + attrValue("MEL") + "d6";
          if (rollModifier > 0) strikeTitle += " +1d6 Ease";
          else if (rollModifier < 0) strikeTitle += " −1d6 Difficulty";
          var result = make("span", "weapon-strike-result", strikeTitle);
          result.title = result.textContent;
          strike.addEventListener("click", function () {
            var text = rollWeaponStrike(weaponFromRow(row));
            result.textContent = text;
            result.title = text;
            setStatus(text, "ok");
          });
          strikeLine.appendChild(strike);
          strikeLine.appendChild(result);
          host.appendChild(strikeLine);
          return;
        }
        var limitValue = (row.querySelector('[data-field="limit"]') || {}).value;
        var type = row.dataset.ammoType || "";
        var variableLimit = /^\s*\*\s*$/.test(String(limitValue || ""));
        var limit = Number(limitValue);
        if (!type && variableLimit) {
          // Built-in weapons such as the Junker's S.H.I.T. carry BLS shots and use no Mags.
          limit = Math.max(1, Math.floor(attrValue("BLS")));
        }
        if ((!type && !variableLimit) || !isFinite(limit) || limit <= 0) {
          host.hidden = true;
          return;
        }
        host.hidden = false;
        var shots = Math.max(0, Number(row.dataset.shots) || 0);
        var stock = Number(mags[type]) || 0;
        if (!stock && type !== "Archery") stock = Number(mags.Relevant) || 0;
        var line = make("div", "weapon-ammo-line");
        var ammoLabel = type === "Archery" ? "Quiver" : (type || weapon.name || "Shots");
        line.appendChild(make("span", "play-ammo-status",
          shots + "/" + limit + " · " + ammoLabel + (type ? " " + stock : "")));
        var fire = make("button", "button button--tiny", "Fire");
        fire.type = "button";
        fire.disabled = shots >= limit;
        fire.title = "Mark one Attack Action. A weapon fires a number of shots equal to its Limit before reloading.";
        fire.addEventListener("click", function () {
          row.dataset.shots = String(Math.min(limit, shots + 1));
          renderWeaponAmmo();
          scheduleSave();
          recordHistory();
        });
        var reload = make("button", "button button--tiny button--ghost", "Reload");
        reload.type = "button";
        reload.disabled = type && type !== "Archery"
          ? !(Number(mags[type]) > 0) && !(Number(mags.Relevant) > 0)
          : false;
        reload.title = type === "Archery"
          ? "Archery reloads immediately after attacking; reset the shot counter."
          : type
            ? "Consume one " + type + " Mag and reset the Limit."
            : (weapon.name || "Built-in") + " reloads at the end of a Rest, or by spending up to 4 Junk " +
              "during a Reload Action; reset the shot counter.";
        reload.addEventListener("click", function () {
          if (type && type !== "Archery") {
            if (Number(mags[type]) > 0) {
              mags[type] -= 1;
            } else if (Number(mags.Relevant) > 0) {
              mags.Relevant -= 1;
            } else {
              setStatus("No " + type + " Mags left.", "error");
              return;
            }
          }
          row.dataset.shots = "0";
          renderMags();
          updateInventoryMeter();
          renderWeaponAmmo();
          scheduleSave();
          recordHistory();
        });
        line.appendChild(fire);
        line.appendChild(reload);
        host.appendChild(line);
      });
    }

    var autoSkillDeltas = {};

    function gearSlotsForLine(line) {
      if (/^headgear\b/i.test(line) || (/\barmor\b/i.test(line) && !/unworn|spare/i.test(line))) {
        return 0;
      }
      var weapon = catalog.find(function (candidate) {
        return line.toLowerCase().indexOf(candidate.name.toLowerCase()) !== -1;
      });
      return weapon && RULES ? (RULES.weaponSize(weapon) === "small" ? 1 : 2) : 1;
    }

    function addGearLine(line) {
      var clean = String(line || "").trim().replace(/^-\s*/, "");
      if (!clean) return;
      if (/starting gear/i.test(clean) || /^[A-Za-z ]+ · (active|passive)$/i.test(clean)) return;
      if (/^mags?\s*:/i.test(clean)) {
        var count = Number((clean.match(/(\d+)/) || [])[1]) || 0;
        if (count) mags.Relevant = (Number(mags.Relevant) || 0) + count;
        return;
      }
      var rationMatch = clean.match(/^(?:rations?\s*:\s*)?(\d+)\s+rations?$/i);
      if (rationMatch) {
        var rationTotal = Number(rationMatch[1]) || 0;
        for (var rationIndex = 0; rationIndex < rationTotal; rationIndex += 1) {
          inventoryItems.push({ name: "Ration", slots: 1 });
        }
        return;
      }
      var magMatch = clean.match(/(\d+)\s+(?:relevant\s+)?mags?\b/i);
      if (magMatch) {
        if (!Object.keys(mags).length) {
          mags.Relevant = (Number(mags.Relevant) || 0) + Number(magMatch[1]);
        }
        clean = clean.replace(magMatch[0], "").replace(/\band\s*$/i, "").trim();
        if (!clean) return;
      }
      var weapon = catalog.find(function (candidate) {
        return clean.toLowerCase().indexOf(candidate.name.toLowerCase()) !== -1;
      });
      if (weapon && collectWeapons().some(function (carried) {
        return carried.name === weapon.name;
      })) return;
      if (inventoryItems.some(function (item) {
        return String(item.name || "").toLowerCase() === clean.toLowerCase();
      })) return;
      inventoryItems.push({ name: clean, slots: gearSlotsForLine(clean) });
    }

    function applyGearLines(key, lines) {
      (lines || []).forEach(addGearLine);
    }

    function migrateLegacyFields(data) {
      if (!data) return;
      if (form.elements.notes && !String(form.elements.notes.value || "").trim()) {
        var legacyNotes = ["traits", "activeAbilities", "passiveAbilities"].map(function (key) {
          return typeof data[key] === "string" ? data[key].trim() : "";
        }).filter(Boolean).join("\n\n");
        if (legacyNotes) form.elements.notes.value = "Legacy sheet notes\n" + legacyNotes;
      }
      if (inventoryItems.length) return;
      [data.rations, data.inventory, data.junk].forEach(function (field) {
        if (typeof field !== "string" || !field.trim()) return;
        field.split(/\n/).forEach(function (line) {
          addGearLine(line);
        });
      });
      renderGear();
    }

    function parseAbilityLine(text) {
      var match = text.match(/^([A-Z][A-Z0-9 ’'&/()\-]{2,})\s*[-–]\s*([^:]{1,45}):\s*(.+)$/);
      if (!match) return null;
      return {
        name: match[1].trim(),
        type: match[2].trim(),
        kind: /passive/i.test(match[2]) ? "passive" : "active",
        text: match[3].trim()
      };
    }

    function contributionFromChapter(chapter) {
      var result = { inventory: [], skills: {} };
      if (!chapter) return result;
      chapter.blocks.forEach(function (block) {
        if (block.type !== "li") return;
        var text = (block.text || "").trim();
        if (!text) return;
        var ability = parseAbilityLine(text);
        if (ability) return;
        var training = text.match(/rank of Training in the (.+?) skill/i);
        if (training) {
          var skill = displayTitle(training[1]);
          if (SKILL_NAMES.indexOf(skill) !== -1) {
            result.skills[skill] = (result.skills[skill] || 0) + 1;
          }
        }
        if (/start with|starting|loadout|headgear|firebomb|body armor|makeshift bow|quiver|inventory/i.test(text)) {
          result.inventory.push(text);
        }
      });
      return result;
    }

    function applySkillDeltas(key, deltas) {
      var previous = autoSkillDeltas[key] || {};
      Object.keys(previous).forEach(function (skill) {
        setSkillRank(skill, Math.max(0, (skillState[skill] || 0) - previous[skill]), false);
      });
      autoSkillDeltas[key] = deltas || {};
      Object.keys(autoSkillDeltas[key]).forEach(function (skill) {
        setSkillRank(skill, Math.min(2, (skillState[skill] || 0) + autoSkillDeltas[key][skill]), false);
      });
    }

    function applySourceContribution(key, label, chapter) {
      var contribution = contributionFromChapter(chapter);
      if (key === "mutation") applyGearLines(key, contribution.inventory);
      applySkillDeltas(key, contribution.skills);
    }

    function findGroupChapter(groupId, label) {
      var group = (BOOK.groups || []).find(function (candidate) { return candidate.id === groupId; });
      var id = group && group.chapters.find(function (chapterId) {
        var chapter = chapterById.get(chapterId);
        return chapter && displayTitle(chapter.title) === label;
      });
      return id ? chapterById.get(id) : null;
    }

    function suggestedAttributeValues(archetype) {
      if (RULES && archetype && archetype.slug) {
        return RULES.suggestedAttributes(archetype.slug);
      }
      var values = { BOD: 0, AGL: 0, SOL: 0, WIT: 0, MEL: 0, BLS: 0 };
      if (!archetype || !archetype.suggestedArray) return values;
      var keyStat = archetype.keyStats && archetype.keyStats[0];
      var nonKey = archetype.keyStats && archetype.keyStats[1];
      archetype.suggestedArray.split(",").forEach(function (part) {
        var match = part.trim().match(/^(\d+)\s+(.+)$/);
        if (!match) return;
        var amount = Number(match[1]);
        var label = match[2].toUpperCase();
        if (label.indexOf("NON-KEY") !== -1 && nonKey) values[nonKey] = amount;
        else if (label.indexOf("KEY STAT") !== -1 && keyStat) values[keyStat] = amount;
        else if (Object.prototype.hasOwnProperty.call(values, label)) values[label] = amount;
      });
      return values;
    }

    function applySuggestedArray(text, keyStats) {
      if (!text) return;
      var values = suggestedAttributeValues({ suggestedArray: text, keyStats: keyStats });
      ATTR_KEYS.forEach(function (key) {
        var input = form.elements["attr" + key];
        if (input) input.value = String(values[key]);
      });
      updateFatigue();
      renderDerived();
    }

    function applyRulesContribution(key, label, entry, includeGear) {
      if (!entry) {
        applySkillDeltas(key, {});
        return;
      }
      if (includeGear) applyGearLines(key, entry.gear);
      var deltas = {};
      if (entry.training.skill && SKILL_NAMES.indexOf(entry.training.skill) !== -1) {
        deltas[entry.training.skill] = 1;
      }
      applySkillDeltas(key, deltas);
    }

    function applyArchetype(choiceMap) {
      var archetype = RULES
        ? RULES.getArchetype(archetypeSelect.value)
        : archetypeBySlug.get(archetypeSelect.value);
      if (!archetype) return;
      applySuggestedArray(archetype.suggestedArray, archetype.keyStats);
      if (RULES) {
        var combat = RULES.combatTrainingFor(currentSelection());
        if (combat.mode === "fixed") {
          setCombatTraining(unique((combat.skills || []).concat(combat.granted || [])));
        } else {
          setCombatTraining([]);
        }
      }
      updateFatigue();
      renderDerived();
    }

    function applyOrigin() {
      if (RULES) {
        applyRulesContribution("origin", "Origin · " + (originSelect.value || "None"),
          RULES.getOrigin(originSelect.value), false);
        return;
      }
      var chapter = findGroupChapter("origins", originSelect.value);
      applySourceContribution("origin", "Origin · " + (originSelect.value || "None"), chapter);
    }

    function applyMutation() {
      if (RULES) {
        var entry = RULES.getMutation(mutationSelect.value);
        if (entry && entry.rules && entry.rules.skipsOrigin && originSelect.value) {
          originSelect.value = "";
          applyRulesContribution("origin", "Origin · None", null);
        }
        applyRulesContribution("mutation", "Mutation · " + (mutationSelect.value || "None"), entry, true);
        syncOriginVisibility();
        syncBuiltInWeapons();
        if (entry && form.elements.armorBonus) {
          refreshArmorSelect();
          var armorOption = RULES.normalizedArmor(currentSelection(), form.elements.armor.value);
          if (armorOption) {
            form.elements.armor.value = armorOption.value;
            form.elements.armorBonus.value = String(armorOption.bonusArmor || 0);
          }
          renderDerived();
        }
        return;
      }
      var chapter = findGroupChapter("mutations-and-more", mutationSelect.value);
      applySourceContribution("mutation", "Mutation · " + (mutationSelect.value || "None"), chapter);
    }

    function autoSkillMinimum(skill) {
      if (body.classList.contains("is-editing")) return 0;
      var minimum = 0;
      var origin = RULES ? RULES.getOrigin(originSelect.value) : null;
      if (origin && origin.training && origin.training.skill === skill) minimum = 1;
      var granted = 0;
      Object.keys(autoSkillDeltas).forEach(function (key) {
        granted += Number(autoSkillDeltas[key][skill]) || 0;
      });
      return Math.min(2, Math.max(minimum, granted));
    }

    function refreshSkillLocks() {
      var editing = body.classList.contains("is-editing");
      skillList.querySelectorAll(".skill-row").forEach(function (row) {
        var skill = row.dataset.skill;
        var minimum = autoSkillMinimum(skill);
        var minus = row.querySelector(".skill-step");
        var rank = skillState[skill] || 0;
        row.querySelectorAll(".skill-step").forEach(function (button) {
          button.disabled = !editing || (button === minus && rank <= minimum);
        });
        if (minus) {
          minus.title = minimum
            ? "Granted automatically by origin or mutation; use Edit to override."
            : "";
        }
        row.classList.toggle("is-granted", minimum > 0);
      });
    }

    function setSkillRank(skill, value, save) {
      var minimum = autoSkillMinimum(skill);
      var rank = Math.max(minimum, Math.min(2, Number(value) || 0));
      skillState[skill] = rank;
      var row = skillList.querySelector('[data-skill="' + skill + '"]');
      if (row) row.querySelector(".skill-rank").textContent = String(rank);
      refreshSkillLocks();
      if (save !== false) {
        syncSkillAbilities();
        refreshStructuredAbilities();
        scheduleSave();
      }
    }

    function collectCombatTraining() {
      return combatTrainingInputs.filter(function (input) {
        return input.checked;
      }).map(function (input) {
        return input.value;
      });
    }

    function setCombatTraining(names) {
      var selected = names || [];
      combatTrainingInputs.forEach(function (input) {
        input.checked = selected.indexOf(input.value) !== -1;
      });
      syncCombatTrainingDisplay();
    }

    function syncCombatTrainingDisplay() {
      combatTrainingInputs.forEach(function (input) {
        var label = input.closest(".combat-training");
        if (label) label.classList.toggle("is-checked", input.checked);
      });
    }

    function syncSkillAbilities() {
      Object.keys(abilityRosterState.skillAbilities).forEach(function (skill) {
        var rank = skillState[skill] || 0;
        var valid = (abilityRosterState.skillAbilities[skill] || []).filter(function (id) {
          var ability = RULES && RULES.getAbility(id);
          return ability && ability.skill === skill;
        }).slice(0, rank);
        if (valid.length) abilityRosterState.skillAbilities[skill] = valid;
        else delete abilityRosterState.skillAbilities[skill];
      });
    }

    function currentSelection() {
      var attrs = {};
      ATTR_KEYS.forEach(function (key) {
        var input = form.elements["attr" + key];
        attrs[key] = Number(input && input.value) || 0;
      });
      return {
        mutation: mutationSelect.value,
        origin: originSelect.value,
        reason: reasonSelect.value,
        archetype: archetypeSelect.value,
        attributes: attrs,
        skills: skillState,
        skillAbilities: abilityRosterState.skillAbilities,
        abilityChoices: abilityRosterState.abilityChoices,
        traits: traitsTaken.map(function (taken) { return taken.id; }),
        combatTraining: collectCombatTraining()
      };
    }

    function currentKeyStat() {
      var archetype = RULES ? RULES.getArchetype(archetypeSelect.value) : null;
      var key = archetype && archetype.keyStats && archetype.keyStats[0];
      return key ? attrValue(key) : 1;
    }

    function renderPlayAbility(ability) {
      var usage = RULES ? RULES.abilityUsage(ability, currentKeyStat()) : null;
      var used = usage && usage.limited
        ? Math.max(0, Math.min(usage.max, Number(abilityUses[ability.id]) || 0))
        : 0;
      var details = make("details", "play-ability");
      details.dataset.abilityId = ability.id;
      var summary = make("summary", "play-ability__summary");
      var head = make("span", "play-ability__head");
      head.appendChild(make("span", "play-ability__name",
        ability.displayName || ability.name));
      head.appendChild(make("span", "play-ability__type chip chip--type",
        ability.type || "Ability"));
      summary.appendChild(head);
      summary.appendChild(make("span", "play-ability__summary-text",
        ability.summary || ability.description || ""));
      if (usage && usage.limited) {
        var uses = make("span", "play-ability__uses");
        uses.title = usage.label + " · resets on " +
          (usage.reset === "rest" ? "Rest" : "a new cycle/downtime") + ".";
        var minus = make("button", "button button--tiny skill-step", "−");
        minus.type = "button";
        minus.setAttribute("aria-label", "Restore one use of " + (ability.displayName || ability.name));
        var count = make("strong", "play-ability__uses-count", used + "/" + usage.max);
        var plus = make("button", "button button--tiny skill-step", "+");
        plus.type = "button";
        plus.setAttribute("aria-label", "Use " + (ability.displayName || ability.name));
        minus.addEventListener("click", function (event) {
          event.preventDefault();
          event.stopPropagation();
          abilityUses[ability.id] = Math.max(0, used - 1);
          scheduleSave();
          recordHistory();
          renderAbilityRoster();
        });
        plus.addEventListener("click", function (event) {
          event.preventDefault();
          event.stopPropagation();
          abilityUses[ability.id] = Math.min(usage.max, used + 1);
          scheduleSave();
          recordHistory();
          renderAbilityRoster();
        });
        uses.appendChild(minus);
        uses.appendChild(count);
        uses.appendChild(plus);
        summary.appendChild(uses);
      }
      details.appendChild(summary);
      var body = make("div", "play-ability__body");
      var source = abilitySourceLabel(ability);
      if (source) body.appendChild(make("p", "play-ability__source", source));
      if (ability.chosenOption) {
        body.appendChild(make("p", "play-ability__chosen",
          "Chosen: " + (ability.chosenOption.displayName || ability.chosenOption.name)));
      }
      body.appendChild(make("p", "play-ability__description",
        ability.description || ability.summary || ""));
      appendAbilityDetails(body, ability);
      if (usage && usage.limited) {
        body.appendChild(make("p", "play-ability__reset-note",
          usage.label + " · resets on " +
          (usage.reset === "rest" ? "Rest" : "a new cycle/downtime") + "."));
      }
      details.appendChild(body);
      return details;
    }

    function currentInventorySelection() {
      return {
        attributes: { BOD: attrValue("BOD") },
        origin: originSelect.value
      };
    }

    function removeInventoryEntry(entry) {
      var label = entry.name || "this item";
      var prompt = entry.type === "mag"
        ? "Remove one " + entry.magType + " Mag?"
        : "Remove " + label + " from your inventory?";
      if (!window.confirm(prompt)) return;
      if (entry.type === "weapon" && entry.row) {
        entry.row.remove();
        renderWeaponCalcs();
        renderWeaponAmmo();
      } else if (entry.type === "mag") {
        mags[entry.magType] = Math.max(0, (Number(mags[entry.magType]) || 0) - 1);
        if (!mags[entry.magType]) delete mags[entry.magType];
        renderMags();
        renderWeaponAmmo();
      } else if (entry.type === "item") {
        if (inventoryItems[entry.itemIndex]) inventoryItems.splice(entry.itemIndex, 1);
        renderInventoryList();
      }
      updateInventoryMeter();
      scheduleSave();
      recordHistory();
      setStatus("Removed " + label + ".", "ok");
    }

    function renderInventorySlots() {
      if (!inventorySlots || !RULES) return;
      var summary = RULES.inventorySummary(currentInventorySelection(), {
        weapons: collectWeapons(),
        items: inventoryItems,
        mags: mags,
        bagBonus: Number(bagBonusInput.value) || 0
      });
      var entries = [];
      Array.prototype.forEach.call(weaponBody.querySelectorAll(".weapon-row"), function (row) {
        var weapon = weaponFromRow(row);
        if (weapon.builtIn) return;
        var size = RULES.weaponSize(weapon);
        entries.push({
          type: "weapon",
          name: weapon.name || "Weapon",
          slots: size === "small" ? 1 : 2,
          meta: (size === "small" ? "Small weapon · 1 slot" : "Large weapon · 2 slots"),
          row: row
        });
      });
      Object.keys(mags).forEach(function (type) {
        var count = Number(mags[type]) || 0;
        if (count <= 0) return;
        entries.push({
          type: "mag",
          name: type + " Mag" + (count === 1 ? "" : "s"),
          slots: count,
          meta: "×" + count + " · " + count + (count === 1 ? " slot" : " slots"),
          magType: type,
          count: count
        });
      });
      inventoryItems.forEach(function (item, index) {
        var slots = Number(item.slots) || 0;
        if (slots > 0) {
          entries.push({
            type: "item",
            name: item.name || "Item",
            slots: slots,
            meta: slots === 1 ? "1 slot" : slots + " slots",
            itemIndex: index
          });
        }
      });
      inventorySlots.replaceChildren();
      if (!entries.length) {
        inventorySlots.appendChild(make("p", "play-empty",
          "No gear carried. Use + Add item to add gear, a weapon, a Mag, or a Ration."));
      }
      entries.forEach(function (entry) {
        var card = make("div", "play-slot play-slot--" + entry.type);
        var span = Math.min(4, Math.max(1, entry.slots));
        card.style.flex = "0 0 " + (span * 5.2) + "rem";
        card.title = entry.name + (entry.meta ? " · " + entry.meta : "");
        card.appendChild(make("span", "play-slot__kind", entry.type === "mag" ? "mags" : entry.type));
        card.appendChild(make("strong", "play-slot__name", entry.name));
        if (entry.meta) card.appendChild(make("span", "play-slot__meta", entry.meta));
        if (entry.type === "mag") {
          var controls = make("div", "play-slot__controls");
          var minus = make("button", "play-slot__adjust", "−");
          minus.type = "button";
          minus.setAttribute("aria-label", "Remove one " + entry.magType + " Mag");
          minus.title = "Remove one " + entry.magType + " Mag";
          minus.addEventListener("click", function (event) {
            event.preventDefault();
            event.stopPropagation();
            removeInventoryEntry(entry);
          });
          var plus = make("button", "play-slot__adjust", "+");
          plus.type = "button";
          plus.setAttribute("aria-label", "Add one " + entry.magType + " Mag");
          plus.title = "Add one " + entry.magType + " Mag";
          plus.addEventListener("click", function (event) {
            event.preventDefault();
            event.stopPropagation();
            addMags(entry.magType, 1);
            scheduleSave();
            recordHistory();
          });
          controls.appendChild(minus);
          controls.appendChild(plus);
          card.appendChild(controls);
        } else if (entry.type === "item") {
          var remove = make("button", "play-slot__remove", "×");
          remove.type = "button";
          remove.setAttribute("aria-label", "Remove " + entry.name);
          remove.title = "Remove " + entry.name;
          remove.addEventListener("click", function (event) {
            event.preventDefault();
            event.stopPropagation();
            removeInventoryEntry(entry);
          });
          card.appendChild(remove);
        }
        inventorySlots.appendChild(card);
      });
      inventorySlots.classList.toggle("is-over", summary.overSlots);
      inventoryOverflow.hidden = !summary.overSlots;
      inventoryOverflow.textContent = summary.overSlots
        ? "Over capacity by " + (summary.used - summary.capacity.slots) + " slot(s)."
        : "";
    }

    function updateInventoryMeter() {
      if (!inventoryMeter || !RULES) return;
      var summary = RULES.inventorySummary(currentInventorySelection(), {
        weapons: collectWeapons(),
        items: inventoryItems,
        mags: mags,
        bagBonus: Number(bagBonusInput.value) || 0
      });
      inventoryMeter.textContent = "Slots " + summary.used + "/" + summary.capacity.slots +
        " · Items " + summary.itemCount + "/" + summary.capacity.maxItems;
      inventoryMeter.dataset.kind = summary.overSlots || summary.overItems ? "error" : "";
      inventoryMeter.title = "Weapons " + summary.weaponSlots + " · Mags " + summary.magSlots +
        " · Items " + summary.itemSlots + " · Base " + summary.capacity.base +
        " + BOD " + summary.capacity.body + " + Origin " + summary.capacity.origin +
        " + Bag " + summary.capacity.bag + ".";
      renderInventorySlots();
    }

    function renderInventoryList() {
      inventoryList.replaceChildren();
      if (!inventoryItems.length) {
        inventoryList.appendChild(make("p", "play-empty",
          "No loose items. Weapons and Mags count automatically."));
        return;
      }
      inventoryItems.forEach(function (item, index) {
        var row = make("div", "play-inventory-row");
        var name = sheetInput("", "text", "", "");
        name.className = "input play-inventory-name";
        name.placeholder = "Item";
        name.value = item.name || "";
        name.setAttribute("aria-label", "Inventory item " + (index + 1));
        name.addEventListener("input", function () {
          item.name = name.value;
          updateInventoryMeter();
          scheduleSave();
        });
        var slots = sheetInput("", "number", "1", "1");
        slots.className = "input play-inventory-slots";
        slots.min = "0";
        slots.max = "12";
        slots.value = String(Number(item.slots) || 0);
        slots.setAttribute("aria-label", "Inventory slots for item " + (index + 1));
        slots.addEventListener("input", function () {
          item.slots = Math.max(0, Number(slots.value) || 0);
          updateInventoryMeter();
          scheduleSave();
        });
        var remove = make("button", "button button--tiny button--danger", "×");
        remove.type = "button";
        remove.setAttribute("aria-label", "Remove inventory item");
        remove.addEventListener("click", function () {
          if (!window.confirm("Remove " + (item.name || "this item") + " from your inventory?")) return;
          inventoryItems.splice(index, 1);
          renderInventoryList();
          updateInventoryMeter();
          scheduleSave();
          recordHistory();
        });
        row.appendChild(name);
        row.appendChild(slots);
        row.appendChild(remove);
        inventoryList.appendChild(row);
      });
    }

    function addInventoryItem(item) {
      inventoryItems.push({
        name: item && item.name ? item.name : "",
        slots: item && item.slots !== undefined ? Number(item.slots) || 0 : 1
      });
      renderInventoryList();
      updateInventoryMeter();
    }

    function addMags(type, count) {
      if (!type) return 0;
      var amount = Math.max(1, Math.min(12, Math.floor(Number(count) || 1)));
      mags[type] = (Number(mags[type]) || 0) + amount;
      renderMags();
      updateInventoryMeter();
      renderWeaponAmmo();
      return amount;
    }

    function addRations(count) {
      var amount = Math.max(1, Math.min(12, Math.floor(Number(count) || 1)));
      for (var i = 0; i < amount; i += 1) {
        inventoryItems.push({ name: "Ration", slots: 1 });
      }
      renderInventoryList();
      updateInventoryMeter();
      return amount;
    }

    function openInventoryItemDialog() {
      openSheetModal("Add to inventory", function (body, close) {
        var formEl = make("form", "sheet-modal__form");
        var typeSelect = make("select", "input");
        [["item", "Item"], ["weapon", "Weapon"], ["mag", "Mag"], ["ration", "Ration"]].forEach(function (entry) {
          var option = make("option", "", entry[1]);
          option.value = entry[0];
          typeSelect.appendChild(option);
        });
        var typeField = sheetField("Type", typeSelect);

        var nameInput = sheetInput("", "text", "Rope, lantern, medkit…", "");
        nameInput.className = "input";
        var slotsInput = sheetInput("", "number", "1", "1");
        slotsInput.className = "input";
        slotsInput.min = "0";
        slotsInput.max = "12";
        slotsInput.step = "1";
        var itemNameField = sheetField("Item name", nameInput);
        var itemSlotsField = sheetField("Slots", slotsInput, "0 for worn or slotless gear.");

        var magType = make("select", "input");
        ["Pistol", "Buck", "Rifle", "Flare", "Archery", "Rare", "Misc", "Relevant"].forEach(function (type) {
          var option = make("option", "", type);
          option.value = type;
          magType.appendChild(option);
        });
        var magCount = sheetInput("", "number", "1", "1");
        magCount.className = "input";
        magCount.min = "1";
        magCount.max = "12";
        magCount.step = "1";
        var magTypeField = sheetField("Mag type", magType);
        var magCountField = sheetField("Mags", magCount);

        var rationCount = sheetInput("", "number", "1", "1");
        rationCount.className = "input";
        rationCount.min = "1";
        rationCount.max = "12";
        rationCount.step = "1";
        var rationField = sheetField("Rations", rationCount,
          "Each Ration takes one inventory slot.");

        var weaponSelect = make("select", "input");
        catalog.forEach(function (weapon, index) {
          var option = make("option", "",
            (weapon.builtIn ? "Built-in · " : "") +
            weapon.category + " · " + weapon.name + " · " + weapon.damage);
          option.value = String(index);
          weaponSelect.appendChild(option);
        });
        var weaponField = sheetField("Weapon", weaponSelect,
          "Weapons are added to the Weapons panel and count their Inventory slots.");

        var actions = make("div", "sheet-modal__actions");
        var cancel = make("button", "button button--tiny button--ghost", "Cancel");
        cancel.type = "button";
        cancel.addEventListener("click", close);
        var add = make("button", "button button--tiny", "Add item");
        add.type = "submit";
        actions.appendChild(cancel);
        actions.appendChild(add);

        function syncTypeFields() {
          var type = typeSelect.value;
          itemNameField.hidden = type !== "item";
          itemSlotsField.hidden = type !== "item";
          weaponField.hidden = type !== "weapon";
          magTypeField.hidden = type !== "mag";
          magCountField.hidden = type !== "mag";
          rationField.hidden = type !== "ration";
          add.textContent = type === "weapon" ? "Add Weapon"
            : type === "mag" ? "Add Mags"
            : type === "ration" ? "Add Rations" : "Add item";
        }
        typeSelect.addEventListener("change", syncTypeFields);
        syncTypeFields();

        formEl.appendChild(typeField);
        formEl.appendChild(itemNameField);
        formEl.appendChild(itemSlotsField);
        formEl.appendChild(weaponField);
        formEl.appendChild(magTypeField);
        formEl.appendChild(magCountField);
        formEl.appendChild(rationField);
        formEl.appendChild(actions);
        formEl.addEventListener("submit", function (event) {
          event.preventDefault();
          var type = typeSelect.value;
          if (type === "weapon") {
            var weapon = catalog[Number(weaponSelect.value)];
            if (!weapon) return;
            if (weapon.restrictedTo &&
                (weapon.restrictedTo.kind !== "mutation" ||
                 slugify(weapon.restrictedTo.key) !== slugify(mutationSelect.value))) {
              setStatus(weapon.name + " is built into the " + weapon.restrictedTo.name +
                " mutation.", "error");
              return;
            }
            addWeaponRow(weapon);
            renderDerived();
            close();
            scheduleSave();
            recordHistory();
            setStatus("Added " + weapon.name + " to Weapons.", "ok");
            return;
          }
          if (type === "mag") {
            var amount = addMags(magType.value, magCount.value);
            close();
            scheduleSave();
            recordHistory();
            setStatus("Added " + amount + " " + magType.value + " Mag" +
              (amount === 1 ? "" : "s") + ".", "ok");
            return;
          }
          if (type === "ration") {
            var rations = addRations(rationCount.value);
            close();
            scheduleSave();
            recordHistory();
            setStatus("Added " + rations + " Ration" + (rations === 1 ? "" : "s") + ".", "ok");
            return;
          }
          var name = nameInput.value.trim() || "Item";
          var slots = Math.max(0, Math.min(12, Number(slotsInput.value) || 0));
          addInventoryItem({ name: name, slots: slots });
          close();
          scheduleSave();
          recordHistory();
          setStatus("Added " + name + ".", "ok");
        });
        body.appendChild(formEl);
      });
    }

    function renderMags() {
      magsList.replaceChildren();
      var types = Object.keys(mags).filter(function (type) {
        return Number(mags[type]) > 0;
      });
      if (!types.length) {
        magsList.appendChild(make("span", "play-empty", "No Mags carried."));
        return;
      }
      types.forEach(function (type) {
        var row = make("div", "play-mag-row");
        row.appendChild(make("span", "play-mag-name", type));
        var minus = make("button", "button button--tiny skill-step", "−");
        minus.type = "button";
        minus.setAttribute("aria-label", "Remove one " + type + " Mag");
        var count = make("strong", "play-mag-count", String(mags[type]));
        var plus = make("button", "button button--tiny skill-step", "+");
        plus.type = "button";
        plus.setAttribute("aria-label", "Add one " + type + " Mag");
        minus.addEventListener("click", function () {
          mags[type] = Math.max(0, (Number(mags[type]) || 0) - 1);
          if (!mags[type]) delete mags[type];
          renderMags();
          updateInventoryMeter();
          renderWeaponAmmo();
          scheduleSave();
          recordHistory();
        });
        plus.addEventListener("click", function () {
          mags[type] = (Number(mags[type]) || 0) + 1;
          renderMags();
          updateInventoryMeter();
          renderWeaponAmmo();
          scheduleSave();
          recordHistory();
        });
        row.appendChild(minus);
        row.appendChild(count);
        row.appendChild(plus);
        magsList.appendChild(row);
      });
    }

    function renderGear() {
      renderInventoryList();
      renderMags();
      updateInventoryMeter();
    }

    function applyStartingMags(creationState) {
      mags = {};
      if (!RULES) return;
      var types = [];
      (creationState.weapons || []).forEach(function (weapon) {
        var type = RULES.magTypeForWeapon(weapon);
        if (type && types.indexOf(type) === -1) types.push(type);
      });
      if (!types.length) types.push("Relevant");
      var pattern = RULES.loadoutPattern(creationState.loadout);
      var total = pattern.mags;
      var origin = RULES.getOrigin(creationState.origin);
      if (origin && origin.rules && origin.rules.extraMag) total += origin.rules.extraMag;
      for (var i = 0; i < total; i += 1) {
        var type = types[i % types.length];
        mags[type] = (Number(mags[type]) || 0) + 1;
      }
    }

    function renderAbilityRoster() {
      if (!abilityRosterEl) return;
      var openAbilities = {};
      abilityRosterEl.querySelectorAll("details[data-ability-id][open]").forEach(function (details) {
        openAbilities[details.dataset.abilityId] = true;
      });
      var openGroups = {};
      var seenGroups = {};
      abilityRosterEl.querySelectorAll("details[data-group]").forEach(function (details) {
        openGroups[details.dataset.group] = details.open;
        seenGroups[details.dataset.group] = true;
      });
      abilityRosterEl.replaceChildren();
      if (!RULES) {
        abilityRosterEl.appendChild(make("p", "sheet-note",
          "Structured abilities are unavailable because the rules data did not load."));
        return;
      }
      var entries = abilityRosterState.ids.map(function (id) {
        return RULES.getAbility(id);
      }).filter(Boolean);
      if (!entries.length) {
        abilityRosterEl.appendChild(make("p", "sheet-note",
          "No structured abilities selected yet. Use the step-by-step builder to choose them."));
        return;
      }
      var typeGroups = [
        ["active", "Active"],
        ["actions", "Actions"],
        ["passive", "Passive"],
        ["downtime", "Downtime"],
        ["other", "Other"]
      ];
      typeGroups.forEach(function (group) {
        var items = entries.filter(function (ability) {
          return RULES.abilityTypeGroup(ability) === group[0];
        }).sort(function (a, b) {
          return String(a.type || "").localeCompare(String(b.type || "")) ||
            String(a.displayName || a.name).localeCompare(String(b.displayName || b.name));
        });
        if (!items.length) return;
        var section = make("details", "ability-roster__group");
        section.dataset.group = group[0];
        section.open = seenGroups[group[0]] ? !!openGroups[group[0]] : group[0] === "active";
        var summary = make("summary", "ability-roster__summary");
        summary.appendChild(make("span", "ability-roster__title", group[1]));
        summary.appendChild(make("span", "ability-roster__count",
          items.length + (items.length === 1 ? " ability" : " abilities")));
        section.appendChild(summary);
        var body = make("div", "ability-roster__items");
        items.forEach(function (ability) {
          var copy = {};
          Object.keys(ability).forEach(function (key) { copy[key] = ability[key]; });
          if (copy.options && copy.options.length) {
            var choice = abilityRosterState.abilityChoices[copy.id];
            copy.chosenOption = copy.options.find(function (option) {
              return option.id === choice ||
                (choice && option.name.toLowerCase() === String(choice).toLowerCase());
            }) || null;
          }
          var details = renderPlayAbility(copy);
          if (openAbilities[copy.id]) details.open = true;
          body.appendChild(details);
        });
        section.appendChild(body);
        abilityRosterEl.appendChild(section);
      });
    }

    function resetAbilityUses(kind, silent) {
      if (!RULES) return;
      abilityRosterState.ids.forEach(function (id) {
        var ability = RULES.getAbility(id);
        var usage = ability ? RULES.abilityUsage(ability, currentKeyStat()) : null;
        if (usage && usage.limited && usage.reset === kind) {
          abilityUses[id] = 0;
        }
      });
      if (silent) return;
      scheduleSave();
      recordHistory();
      renderAbilityRoster();
    }

    function isRation(item) {
      return !!item && /^rations?\b/i.test(String(item.name || "").trim());
    }

    function rationCount() {
      return inventoryItems.filter(isRation).length;
    }

    function consumeRation() {
      var index = inventoryItems.findIndex(isRation);
      if (index === -1) return false;
      inventoryItems.splice(index, 1);
      renderInventoryList();
      updateInventoryMeter();
      return true;
    }

    function restHourlyFatigue() {
      return 3 + attrValue("BOD");
    }

    function openRestDialog() {
      var available = rationCount();
      openSheetModal("Take a Rest", function (body, close) {
        body.appendChild(make("p", "sheet-modal__lead",
          "A Rest consumes 1 Ration regardless of length. Each hour restores " +
          restHourlyFatigue() + " Fatigue (3 + BOD) and removes 1 Stress. Rest abilities reset."));

        var formEl = make("div", "sheet-modal__form");
        var hoursField = make("label", "field");
        hoursField.appendChild(make("span", "field__label", "Hours resting"));
        var hoursInput = make("input", "input");
        hoursInput.type = "number";
        hoursInput.min = "1";
        hoursInput.max = "12";
        hoursInput.step = "1";
        hoursInput.value = "1";
        hoursField.appendChild(hoursInput);
        formEl.appendChild(hoursField);
        body.appendChild(formEl);

        var preview = make("p", "sheet-modal__lead");
        body.appendChild(preview);
        var rationsLine = make("p", "sheet-modal__lead");
        body.appendChild(rationsLine);

        function updatePreview() {
          var hours = Math.max(1, Math.min(12, Math.floor(Number(hoursInput.value) || 1)));
          var max = Math.max(0, Number(form.elements.fatigueMax.value) || 0);
          var fatigue = Math.max(0, Number(form.elements.fatigue.value) || 0);
          var stress = Math.max(0, Number(form.elements.stress.value) || 0);
          var fatigueGain = Math.min(Math.max(0, max - fatigue), hours * restHourlyFatigue());
          var stressLoss = Math.min(stress, hours);
          preview.textContent = "After " + hours + " hour" + (hours === 1 ? "" : "s") +
            ": +" + fatigueGain + " Fatigue, −" + stressLoss + " Stress.";
          rationsLine.textContent = available
            ? available + " Ration" + (available === 1 ? "" : "s") + " available; this Rest spends 1."
            : "No Ration in inventory. Add a Ration before resting.";
        }
        hoursInput.addEventListener("input", updatePreview);
        updatePreview();

        var footer = make("div", "sheet-modal__actions");
        var cancel = make("button", "button button--tiny button--ghost", "Cancel");
        cancel.type = "button";
        cancel.addEventListener("click", close);
        footer.appendChild(cancel);
        var confirm = make("button", "button button--tiny", "Rest");
        confirm.type = "button";
        confirm.disabled = !available;
        confirm.addEventListener("click", function () {
          var hours = Math.max(1, Math.min(12, Math.floor(Number(hoursInput.value) || 1)));
          if (!consumeRation()) {
            setStatus("A Rest needs 1 Ration.", "error");
            updatePreview();
            return;
          }
          var max = Math.max(0, Number(form.elements.fatigueMax.value) || 0);
          var fatigue = Math.max(0, Number(form.elements.fatigue.value) || 0);
          var stress = Math.max(0, Number(form.elements.stress.value) || 0);
          var gain = Math.min(Math.max(0, max - fatigue), hours * restHourlyFatigue());
          form.elements.fatigue.value = String(Math.min(max, fatigue + gain));
          form.elements.stress.value = String(Math.max(0, stress - hours));
          resetAbilityUses("rest", true);
          renderAbilityRoster();
          clampFatigue();
          scheduleSave();
          recordHistory();
          setStatus("Rested " + hours + " hour" + (hours === 1 ? "" : "s") +
            ": +" + gain + " Fatigue, −" + Math.min(stress, hours) + " Stress, −1 Ration.", "ok");
          close();
        });
        footer.appendChild(confirm);
        body.appendChild(footer);
      });
    }

    function applyDowntime() {
      if (!window.confirm(
        "Complete a Safe Zone Downtime? This restores maximum Fatigue, clears Stress, " +
        "reduces exhaustion by one stage, and resets once-per-cycle abilities.")) {
        return;
      }
      var max = Math.max(0, Number(form.elements.fatigueMax.value) || 0);
      form.elements.fatigue.value = String(max);
      form.elements.stress.value = "0";
      var stage = Math.max(0, (Number(exhaustionSelect.value) || 0) - 1);
      exhaustionSelect.value = String(stage);
      syncExhaustion();
      traitSpentThisDowntime = false;
      renderTraits();
      resetAbilityUses("rest", true);
      resetAbilityUses("day", true);
      renderAbilityRoster();
      clampFatigue();
      scheduleSave();
      recordHistory();
      setStatus("Downtime complete: Fatigue restored, Stress cleared, exhaustion reduced" +
        (stage ? " to stage " + stage : " to none") + ". One new Trait may be unlocked.", "ok");
    }

    resetUsesButton.addEventListener("click", function () {
      resetAbilityUses("rest", true);
      resetAbilityUses("day", true);
      renderAbilityRoster();
      scheduleSave();
      recordHistory();
      setStatus("Ability uses reset.", "ok");
    });

    restButton.addEventListener("click", openRestDialog);
    downtimeButton.addEventListener("click", applyDowntime);

    function refreshStructuredAbilities() {
      if (!RULES || !abilityRosterEl) return;
      syncSkillAbilities();
      abilityRosterState.ids = RULES.abilitiesFor(currentSelection()).map(function (ability) {
        return ability.id;
      });
      renderAbilityRoster();
    }

    function renderWeaponTagCell(td, tags) {
      td.replaceChildren();
      var parsed = RULES ? RULES.parseWeaponTags(tags) : [];
      if (!parsed.length) {
        td.appendChild(make("span", "play-empty", "—"));
        return;
      }
      parsed.forEach(function (tag) {
        var chip = make("span", "weapon-tag", tag.name);
        chip.title = tag.description;
        chip.setAttribute("data-tip", tag.description);
        chip.setAttribute("aria-label", tag.name + ": " + tag.description);
        td.appendChild(chip);
      });
    }

    function addWeaponRow(weapon) {
      weapon = weapon || {};
      var catalogWeapon = catalog.find(function (candidate) {
        return candidate.name === weapon.name;
      });
      var builtIn = !!(weapon.builtIn || (catalogWeapon && catalogWeapon.builtIn));
      var ammoType = weapon.ammoType !== undefined && weapon.ammoType !== null && weapon.ammoType !== ""
        ? weapon.ammoType
        : (weapon.magType !== undefined ? weapon.magType :
          (RULES ? RULES.magTypeForWeapon(catalogWeapon || weapon) : ""));
      var row = make("div", "weapon-row" + (builtIn ? " weapon-row--built-in" : ""));
      row.dataset.tags = weapon.tags || "";
      row.dataset.ammoType = ammoType || "";
      row.dataset.shots = String(Math.max(0, Number(weapon.shots) || 0));
      row.dataset.category = weapon.category || (catalogWeapon ? catalogWeapon.category : "");
      row.dataset.builtIn = builtIn ? "1" : "";

      var top = make("div", "weapon-row__top");
      var name = sheetInput("", "text", "Weapon name", weapon.name || "");
      name.className = "input sheet-weapon-input weapon-name";
      name.dataset.field = "name";
      name.setAttribute("aria-label", "Weapon name");
      name.addEventListener("input", function () {
        name.title = name.value;
        updateInventoryMeter();
      });
      var size = make("span", "weapon-size",
        (builtIn ? "Built-in · " : "") +
        (RULES && RULES.weaponSize(catalogWeapon || weapon) === "small" ? "Small" : "Large"));
      size.title = builtIn
        ? "Built into the character by a mutation; no Inventory slots and no hands required."
        : "";
      var remove = make("button", "button button--tiny button--danger weapon-remove", "×");
      remove.type = "button";
      remove.setAttribute("aria-label", "Remove weapon");
      remove.addEventListener("click", function () {
        var weaponName = name.value.trim() || "this weapon";
        if (!window.confirm("Remove " + weaponName + "?")) return;
        row.remove();
        renderWeaponAmmo();
        renderWeaponCalcs();
        updateInventoryMeter();
        scheduleSave();
        recordHistory();
      });
      top.appendChild(name);
      top.appendChild(size);
      top.appendChild(remove);
      row.appendChild(top);

      var meta = make("div", "weapon-row__meta");
      [
        ["skill", weapon.skill || "", "Skill"],
        ["limit", weapon.limit || "", "Limit"]
      ].forEach(function (entry) {
        var field = make("label", "weapon-mini");
        field.appendChild(make("span", "weapon-mini__label", entry[2]));
        var input = sheetInput("", "text", "", entry[1]);
        input.className = "input sheet-weapon-input";
        input.dataset.field = entry[0];
        input.setAttribute("aria-label", "Weapon " + entry[0]);
        input.title = entry[1];
        input.addEventListener("input", function () {
          input.title = input.value;
          if (entry[0] === "limit") renderWeaponAmmo();
        });
        field.appendChild(input);
        meta.appendChild(field);
      });

      var damageField = make("label", "weapon-mini weapon-mini--damage");
      damageField.appendChild(make("span", "weapon-mini__label", "Damage"));
      var damage = sheetInput("", "text", "", weapon.damage || "");
      damage.className = "input sheet-weapon-input";
      damage.dataset.field = "damage";
      damage.setAttribute("aria-label", "Weapon damage");
      damage.title = weapon.damage || "";
      damage.addEventListener("input", function () {
        damage.title = damage.value;
        renderWeaponCalcs();
      });
      damageField.appendChild(damage);
      var calc = make("span", "weapon-calc");
      damageField.appendChild(calc);
      meta.appendChild(damageField);
      row.appendChild(meta);

      var ammoHost = make("div", "weapon-row__ammo");
      ammoHost.hidden = true;
      row.appendChild(ammoHost);

      var tagsCell = make("div", "weapon-tags-cell");
      renderWeaponTagCell(tagsCell, row.dataset.tags);
      row.appendChild(tagsCell);
      weaponBody.appendChild(row);
    }

    function weaponFromRow(row) {
      var weapon = {};
      row.querySelectorAll(".sheet-weapon-input").forEach(function (input) {
        weapon[input.dataset.field] = input.value;
      });
      weapon.tags = row.dataset.tags || "";
      weapon.category = row.dataset.category || "";
      weapon.ammoType = row.dataset.ammoType || "";
      weapon.shots = Math.max(0, Number(row.dataset.shots) || 0);
      weapon.builtIn = row.dataset.builtIn === "1";
      return weapon;
    }

    function collectWeapons() {
      return Array.prototype.map.call(weaponBody.querySelectorAll(".weapon-row"), weaponFromRow)
        .filter(function (weapon) {
          return weapon.name || weapon.skill || weapon.limit || weapon.damage || weapon.tags;
        });
    }

    function syncBuiltInWeapons() {
      if (!RULES) return;
      var mutation = RULES.getMutation(mutationSelect.value);
      var granted = [];
      if (mutation) {
        mutation.abilities.forEach(function (ability) {
          if (ability.weapon) granted.push(ability.weapon);
        });
      }
      var names = granted.map(function (weapon) { return weapon.name; });
      Array.prototype.forEach.call(weaponBody.querySelectorAll(".weapon-row"), function (row) {
        if (row.dataset.builtIn !== "1") return;
        var nameInput = row.querySelector(".weapon-name");
        var name = nameInput ? nameInput.value : "";
        if (names.indexOf(name) === -1) row.remove();
      });
      var carried = collectWeapons();
      granted.forEach(function (weapon) {
        var present = carried.some(function (candidate) {
          return candidate.name === weapon.name;
        });
        if (!present) addWeaponRow(weapon);
      });
      updateInventoryMeter();
    }

    function applyWeapons(list) {
      weaponBody.replaceChildren();
      (list || []).forEach(function (weapon) { addWeaponRow(weapon); });
      syncBuiltInWeapons();
    }

    function pruneGearWeapons() {
      var carried = collectWeapons().map(function (weapon) {
        return String(weapon.name || "").toLowerCase();
      }).filter(Boolean);
      if (!carried.length) return;
      inventoryItems = inventoryItems.filter(function (item) {
        var name = String(item.name || "").toLowerCase();
        return !carried.some(function (weaponName) {
          return name.indexOf(weaponName) === 0;
        });
      });
    }

    addWeaponButton.addEventListener("click", function () {
      var weapon = catalog[Number(catalogSelect.value)];
      if (!weapon) return;
      if (weapon.restrictedTo &&
          (weapon.restrictedTo.kind !== "mutation" ||
           slugify(weapon.restrictedTo.key) !== slugify(mutationSelect.value))) {
        setStatus(weapon.name + " is built into the " + weapon.restrictedTo.name +
          " mutation.", "error");
        return;
      }
      if (weapon.builtIn && collectWeapons().some(function (carried) {
        return carried.name === weapon.name;
      })) {
        setStatus(weapon.name + " is already on the sheet.", "error");
        return;
      }
      addWeaponRow(weapon);
      renderDerived();
      scheduleSave();
      recordHistory();
    });
    applyWeapons([]);

    addInventoryButton.addEventListener("click", function () {
      openInventoryItemDialog();
    });

    addMagButton.addEventListener("click", function () {
      var type = magTypeSelect.value;
      if (!type) return;
      mags[type] = (Number(mags[type]) || 0) + 1;
      renderMags();
      updateInventoryMeter();
      renderWeaponAmmo();
      scheduleSave();
      recordHistory();
    });

    bagBonusInput.addEventListener("input", function () {
      updateInventoryMeter();
      scheduleSave();
    });

    function collect() {
      var data = { version: 1, savedAt: new Date().toISOString(), attributes: {} };
      form.querySelectorAll(".input").forEach(function (input) {
        if (!input.name || input.name === "import") return;
        if (input.name.indexOf("attr") === 0) {
          data.attributes[input.name.slice(4)] = input.value;
        } else {
          data[input.name] = input.value;
        }
      });
      data.weapons = collectWeapons();
      data.skills = {};
      SKILL_NAMES.forEach(function (skill) {
        data.skills[skill] = skillState[skill] || 0;
      });
      data.combatTraining = collectCombatTraining();
      data.abilityIds = abilityRosterState.ids.slice();
      data.skillAbilities = {};
      Object.keys(abilityRosterState.skillAbilities).forEach(function (skill) {
        data.skillAbilities[skill] = abilityRosterState.skillAbilities[skill].slice();
      });
      data.abilityChoices = {};
      Object.keys(abilityRosterState.abilityChoices).forEach(function (abilityId) {
        data.abilityChoices[abilityId] = abilityRosterState.abilityChoices[abilityId];
      });
      data.abilityUses = {};
      Object.keys(abilityUses).forEach(function (abilityId) {
        data.abilityUses[abilityId] = abilityUses[abilityId];
      });
      data.inventoryItems = inventoryItems.map(function (item) {
        return { name: item.name || "", slots: Number(item.slots) || 0 };
      });
      data.mags = {};
      Object.keys(mags).forEach(function (type) {
        data.mags[type] = Number(mags[type]) || 0;
      });
      data.traitsTaken = traitsTaken.map(function (taken) {
        return {
          id: taken.id,
          name: taken.name,
          baseName: taken.baseName,
          rank: taken.rank,
          cost: taken.cost,
          isPath: taken.isPath
        };
      });
      data.traitSpentThisDowntime = !!traitSpentThisDowntime;
      data.majorActions = Math.max(0, Math.min(1, Number(actionState.major) || 0));
      data.minorActions = Math.max(0, Math.min(2, Number(actionState.minor) || 0));
      return data;
    }

    function apply(data) {
      if (!data || typeof data !== "object") return false;
      var importedArmor = data.armor;
      form.querySelectorAll(".input").forEach(function (input) {
        if (!input.name || input.name === "import") return;
        var value;
        if (input.name.indexOf("attr") === 0) {
          value = (data.attributes || {})[input.name.slice(4)];
        } else {
          value = data[input.name];
        }
        if (input.name === "archetype" && value && RULES) {
          var importedArchetype = RULES.getArchetype(value);
          if (importedArchetype && importedArchetype.slug) value = importedArchetype.slug;
        }
        if (input.name === "reason" && value && RULES) {
          var importedReason = RULES.getReason(value);
          if (importedReason && importedReason.name) value = importedReason.name;
        }
        if ((input.name === "mutation" || input.name === "origin") && value && RULES) {
          var importedEntry = input.name === "mutation"
            ? RULES.getMutation(value)
            : RULES.getOrigin(value);
          if (importedEntry && importedEntry.name) value = importedEntry.name;
        }
        if (input.name === "armor") return;
        if (value !== undefined && value !== null) input.value = value;
      });
      refreshArmorSelect();
      if (form.elements.armor && importedArmor !== undefined && importedArmor !== null) {
        var importedArmorOption = Array.prototype.find.call(form.elements.armor.options, function (option) {
          return option.value === String(importedArmor) ||
            option.textContent.trim() === String(importedArmor).trim();
        });
        form.elements.armor.value = importedArmorOption ? importedArmorOption.value : "0";
      }
      if (form.elements.renown && !form.elements.renown.value) {
        form.elements.renown.value = "0";
      }
      if (form.elements.bagBonus && !form.elements.bagBonus.value) {
        form.elements.bagBonus.value = "0";
      }
      applyWeapons(Array.isArray(data.weapons) ? data.weapons : []);
      var importedStructuredInventory = Array.isArray(data.inventoryItems);
      inventoryItems = (Array.isArray(data.inventoryItems) ? data.inventoryItems : [])
        .map(function (item) {
          return {
            name: item && item.name ? String(item.name) : "",
            slots: Math.max(0, Number(item && item.slots) || 0)
          };
        }).filter(function (item) {
          return item.name || item.slots;
        });
      pruneGearWeapons();
      mags = {};
      Object.keys(data.mags || {}).forEach(function (type) {
        var count = Number(data.mags[type]) || 0;
        if (count > 0) mags[type] = count;
      });
      actionState = {
        major: Math.max(0, Math.min(1, Number(data.majorActions) || 0)),
        minor: Math.max(0, Math.min(2, Number(data.minorActions) || 0))
      };
      if (actionState.major > 0) actionState.minor = 0;
      else if (actionState.minor > 0) actionState.major = 0;
      traitsTaken = (Array.isArray(data.traitsTaken) ? data.traitsTaken : [])
        .map(function (taken) {
          if (!taken || typeof taken !== "object") return null;
          var name = String(taken.name || "").trim();
          if (!name) return null;
          return {
            id: String(taken.id || ""),
            name: name,
            baseName: String(taken.baseName || name),
            rank: Math.max(1, Number(taken.rank) || 1),
            cost: Math.max(0, Number(taken.cost) || 0),
            isPath: !!taken.isPath
          };
        }).filter(Boolean);
      traitSpentThisDowntime = !!data.traitSpentThisDowntime;
      renderTraits();
      if (form.elements.exhaustion) {
        form.elements.exhaustion.value = String(Math.max(0, Math.min(6,
          Number(data.exhaustion) || 0)));
      }
      if (form.elements.armorBonus) {
        var importedMutation = RULES ? RULES.getMutation(data.mutation) : null;
        var importedArmorBonus = importedMutation && !importedMutation.rules.cannotWearArmor
          ? importedMutation.rules.bonusArmor || 0
          : 0;
        form.elements.armorBonus.value = data.armorBonus !== undefined
          ? String(data.armorBonus)
          : String(importedArmorBonus);
      }
      var storedSkills = data.skills || {};
      SKILL_NAMES.forEach(function (skill) {
        var value = storedSkills[skill];
        if (value === undefined && skill === "Distracting") {
          value = storedSkills.Distraction;
        }
        setSkillRank(skill, value || 0, false);
      });
      setCombatTraining(Array.isArray(data.combatTraining) ? data.combatTraining : []);
      abilityRosterState.skillAbilities = data.skillAbilities || {};
      abilityRosterState.abilityChoices = data.abilityChoices || {};
      abilityUses = data.abilityUses || {};
      abilityRosterState.ids = Array.isArray(data.abilityIds) ? data.abilityIds.slice() : [];
      if (RULES && !abilityRosterState.ids.length &&
          (data.archetype || data.mutation || data.origin)) {
        refreshStructuredAbilities();
      } else {
        renderAbilityRoster();
      }
      console.log("apply-before-migrate", importedStructuredInventory, inventoryItems.length, data.inventory, data.notes);
      if (!importedStructuredInventory || !inventoryItems.length) migrateLegacyFields(data);
      setRollModifier(0);
      renderGear();
      updateArchetypeReference();
      renderDerived();
      return true;
    }

    var historyUndo = [];
    var historyRedo = [];
    var historyCurrent = "";
    var historyTimer = null;
    var historySuspended = false;

    function historySnapshot() {
      var data = collect();
      delete data.savedAt;
      return JSON.stringify(data);
    }

    function updateHistoryButtons() {
      if (!undoButton || !redoButton) return;
      var blocked = body.classList.contains("is-creating");
      undoButton.disabled = blocked || !historyUndo.length;
      redoButton.disabled = blocked || !historyRedo.length;
    }

    function resetHistory() {
      window.clearTimeout(historyTimer);
      historyTimer = null;
      historyUndo = [];
      historyRedo = [];
      historySuspended = false;
      historyCurrent = historySnapshot();
      updateHistoryButtons();
    }

    function commitHistory() {
      if (historySuspended) return;
      window.clearTimeout(historyTimer);
      historyTimer = null;
      var current = historySnapshot();
      if (current === historyCurrent) return;
      historyUndo.push(historyCurrent);
      if (historyUndo.length > 80) historyUndo.shift();
      historyRedo = [];
      historyCurrent = current;
      updateHistoryButtons();
    }

    function queueHistory() {
      if (historySuspended) return;
      window.clearTimeout(historyTimer);
      historyTimer = window.setTimeout(commitHistory, 450);
    }

    function recordHistory() {
      if (historySuspended) return;
      commitHistory();
    }

    function restoreHistory(snapshot, message) {
      historySuspended = true;
      apply(JSON.parse(snapshot));
      setEditing(body.classList.contains("is-editing"));
      updatePlayHeader();
      historySuspended = false;
      historyCurrent = historySnapshot();
      saveLocal();
      updateHistoryButtons();
      if (message) setStatus(message, "ok");
    }

    function undoSheet() {
      if (historySuspended || body.classList.contains("is-creating")) return;
      commitHistory();
      if (!historyUndo.length) return;
      historyRedo.push(historyCurrent);
      restoreHistory(historyUndo.pop(), "Undid the last change.");
    }

    function redoSheet() {
      if (historySuspended || body.classList.contains("is-creating")) return;
      commitHistory();
      if (!historyRedo.length) return;
      historyUndo.push(historyCurrent);
      restoreHistory(historyRedo.pop(), "Redid the change.");
    }

    function archetypeFatigue(archetype, bod) {
      if (!archetype) return null;
      if (RULES) {
        var ruleValue = RULES.fatigue(archetype.slug, bod);
        if (ruleValue !== null) return ruleValue;
      }
      var value = archetype.fatigue.base + archetype.fatigue.perBody * (Number(bod) || 0);
      return Math.max(archetype.fatigue.minimum || 0, value);
    }

    function updateFatigue() {
      var archetype = archetypeBySlug.get(archetypeSelect.value);
      var max = archetypeFatigue(archetype, form.elements.attrBOD.value);
      if (max !== null) form.elements.fatigueMax.value = String(max);
      renderDerived();
    }

    function updateArchetypeReference() {
      reference.replaceChildren();
      var archetype = archetypeBySlug.get(archetypeSelect.value);
      if (!archetype) {
        reference.hidden = true;
        return;
      }
      reference.hidden = false;
      reference.appendChild(make("p", "chapter__kicker", "At the table"));
      reference.appendChild(make("h2", "", displayTitle(archetype.name)));
      reference.appendChild(make("p", "sheet-reference__tagline", archetype.tagline));
      var list = make("ul", "sheet-reference__abilities");
      archetype.abilities.forEach(function (ability) {
        var item = make("li");
        item.appendChild(make("strong", "", ability.name + " — "));
        item.appendChild(document.createTextNode(ability.summary));
        list.appendChild(item);
      });
      reference.appendChild(list);
      reference.appendChild(el("a", "button button--ghost", "Open archetype page",
        archetypeHref(archetype.slug)));
    }

    function setStatus(message, kind) {
      status.textContent = message;
      status.dataset.kind = kind || "";
    }

    function updatePlayHeader() {
      var name = form.elements.name ? form.elements.name.value.trim() : "";
      playName.textContent = name || "Character sheet";
      syncIdentityDisplay();
    }

    function setEditing(enabled) {
      body.classList.toggle("is-editing", !!enabled);
      setRollModifier(0);
      identitySection.querySelectorAll(".sheet-grid input,.sheet-grid select,.sheet-grid textarea")
        .forEach(function (field) {
        field.disabled = !enabled;
      });
      statsGrid.querySelectorAll("input,select").forEach(function (field) {
        field.disabled = !enabled;
      });
      ["fatigue", "stress", "exhaustion"].forEach(function (name) {
        if (form.elements[name]) form.elements[name].disabled = false;
      });
      weaponBody.querySelectorAll(".sheet-weapon-input").forEach(function (field) {
        field.disabled = !enabled;
      });
      skillList.querySelectorAll(".skill-step").forEach(function (button) {
        button.disabled = !enabled;
      });
      combatTrainingInputs.forEach(function (input) {
        input.disabled = !enabled;
      });
      if (moreMenu) moreMenu.open = false;
      editButton.textContent = enabled ? "Done" : "Edit";
      editButton.setAttribute("aria-pressed", enabled ? "true" : "false");
      editButton.title = enabled
        ? "Lock identity and automatic choices again."
        : "Unlock identity and automatic choices for correction.";
      if (!enabled) {
        var changed = false;
        SKILL_NAMES.forEach(function (skill) {
          var minimum = autoSkillMinimum(skill);
          if ((skillState[skill] || 0) < minimum) {
            setSkillRank(skill, minimum, false);
            changed = true;
          }
        });
        refreshSkillLocks();
        if (changed) refreshStructuredAbilities();
      } else {
        refreshSkillLocks();
      }
    }

    function enterPlayMode() {
      body.classList.remove("is-creating");
      body.classList.add("has-character");
      creationPanel.open = false;
      setEditing(false);
      updatePlayHeader();
      updateHistoryButtons();
    }

    function savedSheetExists() {
      try {
        return !!window.localStorage.getItem(SHEET_KEY);
      } catch (error) {
        return false;
      }
    }

    function enterCreationMode() {
      body.classList.remove("has-character");
      body.classList.add("is-creating");
      setRollModifier(0);
      creationBackToSheet.hidden = !savedSheetExists();
      creationPanel.open = true;
      setEditing(true);
      renderCreationStep(true);
      updateHistoryButtons();
      creationPanel.scrollIntoView({ block: "start" });
    }

    var saveTimer = null;
    function scheduleSave() {
      window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(saveLocal, 600);
    }

    function saveLocal() {
      window.clearTimeout(saveTimer);
      try {
        window.localStorage.setItem(SHEET_KEY, JSON.stringify(collect()));
        setStatus("Saved locally at " + new Date().toLocaleTimeString() + ".", "ok");
      } catch (error) {
        setStatus("Could not save locally: " + error.message, "error");
      }
    }

    archetypeSelect.addEventListener("change", function () {
      applyArchetype();
      updateFatigue();
      updateArchetypeReference();
      refreshStructuredAbilities();
      scheduleSave();
    });
    originSelect.addEventListener("change", function () {
      applyOrigin();
      renderDerived();
      refreshStructuredAbilities();
      scheduleSave();
    });
    mutationSelect.addEventListener("change", function () {
      applyMutation();
      renderDerived();
      refreshStructuredAbilities();
      scheduleSave();
    });
    reasonSelect.addEventListener("change", function () {
      renderDerived();
      scheduleSave();
    });
    form.elements.attrBOD.addEventListener("input", function () {
      updateFatigue();
      scheduleSave();
    });
    ["fatigue", "fatigueMax"].forEach(function (name) {
      var input = form.elements[name];
      if (!input) return;
      input.addEventListener("input", clampFatigue);
    });
    ["AGL", "SOL", "WIT", "MEL", "BLS"].forEach(function (key) {
      var input = form.elements["attr" + key];
      if (!input) return;
      input.addEventListener("input", function () {
        renderDerived();
        scheduleSave();
      });
    });
    form.elements.armor.addEventListener("change", function () {
      if (RULES && form.elements.armorBonus) {
        var mutation = RULES.getMutation(mutationSelect.value);
        form.elements.armorBonus.value = mutation && !mutation.rules.cannotWearArmor
          ? String(mutation.rules.bonusArmor || 0)
          : "0";
      }
      renderDerived();
      scheduleSave();
    });
    form.addEventListener("input", function () {
      scheduleSave();
      queueHistory();
    });
    form.addEventListener("change", recordHistory);
    form.addEventListener("submit", function (event) {
      event.preventDefault();
    });
    form.elements.name.addEventListener("input", updatePlayHeader);

    saveButton.addEventListener("click", saveLocal);
    undoButton.addEventListener("click", undoSheet);
    redoButton.addEventListener("click", redoSheet);

    document.addEventListener("keydown", function (event) {
      var key = String(event.key || "").toLowerCase();
      var modifier = event.ctrlKey || event.metaKey;
      if (!modifier || (key !== "z" && key !== "y")) return;
      if (!body.classList.contains("has-character") ||
          body.classList.contains("is-creating") ||
          document.querySelector(".sheet-modal")) return;
      if (event.target && /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) return;
      if (key === "y" || event.shiftKey) {
        event.preventDefault();
        redoSheet();
      } else {
        event.preventDefault();
        undoSheet();
      }
    });

    newCharacterButton.addEventListener("click", function () {
      enterCreationMode();
    });

    editButton.addEventListener("click", function () {
      var enabled = !body.classList.contains("is-editing");
      setEditing(enabled);
      scheduleSave();
      recordHistory();
    });

    exportButton.addEventListener("click", function () {
      var data = collect();
      var name = (data.name || "cartographer").toLowerCase().replace(/[^a-z0-9]+/g, "-");
      var blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      var url = URL.createObjectURL(blob);
      var anchor = make("a");
      anchor.href = url;
      anchor.download = "blackout-" + name + ".json";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setStatus("Exported " + anchor.download + ".", "ok");
    });

    function importCharacterFile(file) {
      if (!file) return;
      if (body.classList.contains("is-creating") && savedSheetExists() &&
          !window.confirm("Import this character and replace the sheet saved in this browser?")) {
        return;
      }
      var reader = new FileReader();
      reader.addEventListener("load", function () {
        try {
          var data = JSON.parse(reader.result);
          if (!apply(data)) throw new Error("The file did not contain a character object.");
          try {
            window.localStorage.removeItem(CREATION_KEY);
          } catch (error) {
            /* Ignore storage failures. */
          }
          creation = creationDefaultState();
          enterPlayMode();
          saveLocal();
          resetHistory();
          setStatus("Imported " + file.name + ".", "ok");
        } catch (error) {
          setStatus("Import failed: " + error.message, "error");
          if (body.classList.contains("is-creating")) {
            setCreationStatus("Import failed: " + error.message, "error");
          }
        }
      });
      reader.readAsText(file);
    }

    importInput.addEventListener("change", function () {
      importCharacterFile(importInput.files && importInput.files[0]);
      importInput.value = "";
      moreMenu.open = false;
    });

    clearButton.addEventListener("click", function () {
      if (!window.confirm("Clear this sheet? Export first if you want to keep it.")) return;
      form.reset();
      if (renownInput) renownInput.value = "0";
      if (bagBonusInput) bagBonusInput.value = "0";
      inventoryItems = [];
      mags = {};
      traitsTaken = [];
      traitSpentThisDowntime = false;
      actionState = { major: 0, minor: 0 };
      SKILL_NAMES.forEach(function (skill) { setSkillRank(skill, 0, false); });
      setCombatTraining([]);
      abilityRosterState.ids = [];
      abilityRosterState.skillAbilities = {};
      abilityRosterState.abilityChoices = {};
      abilityUses = {};
      renderAbilityRoster();
      applyWeapons([]);
      renderGear();
      renderTraits();
      renderDerived();
      window.localStorage.removeItem(SHEET_KEY);
      updateArchetypeReference();
      creation = creationDefaultState();
      try {
        window.localStorage.removeItem(CREATION_KEY);
      } catch (error) {
        /* Ignore storage failures. */
      }
      enterCreationMode();
      resetHistory();
      setStatus("Sheet cleared.", "");
    });

    var stored = null;
    try {
      stored = JSON.parse(window.localStorage.getItem(SHEET_KEY) || "null");
    } catch (error) {
      stored = null;
    }
    if (stored) {
      apply(stored);
      setStatus("Loaded your local sheet.", "ok");
    } else if (selected) {
      applyArchetype();
      updateFatigue();
      updateArchetypeReference();
      refreshStructuredAbilities();
      setStatus("Started from " + selected.name + ".", "");
    } else {
      updateArchetypeReference();
    }

    /* ---------- Step-by-step creation ---------- */

    function creationDefaultState() {
      var attributes = {};
      var array = [1, 1, 1, 2, 2, 3];
      ATTR_KEYS.forEach(function (key, index) { attributes[key] = array[index]; });
      var skills = {};
      SKILL_NAMES.forEach(function (skill) { skills[skill] = 0; });
      return {
        step: 0,
        name: "",
        mutation: "",
        origin: "",
        reason: "",
        archetype: "",
        attributes: attributes,
        attributesTouched: false,
        skills: skills,
        skillAbilities: {},
        combatTraining: [],
        abilityChoices: {},
        weapons: [],
        loadout: "large-small",
        armor: "1",
        armorBonus: 0,
        headgear: false
      };
    }

    function normalizeCreationState(raw) {
      var state = creationDefaultState();
      if (!raw || typeof raw !== "object") return state;
      state.step = Math.max(0, Math.min(CREATION_STEPS.length - 1, Number(raw.step) || 0));
      ["name", "mutation", "origin", "reason", "archetype", "loadout", "armor"].forEach(function (key) {
        if (typeof raw[key] === "string") state[key] = raw[key];
      });
      if (state.loadout !== "small") state.loadout = "large-small";
      state.attributesTouched = !!raw.attributesTouched;
      if (raw.attributes) {
        ATTR_KEYS.forEach(function (key) {
          var value = Number(raw.attributes[key]);
          if (isFinite(value)) state.attributes[key] = Math.max(0, Math.min(4, value));
        });
      }
      if (raw.skills) {
        SKILL_NAMES.forEach(function (skill) {
          var stored = raw.skills[skill];
          if (stored === undefined && skill === "Distracting") {
            stored = raw.skills.Distraction;
          }
          var value = Number(stored);
          if (isFinite(value)) state.skills[skill] = Math.max(0, Math.min(2, value));
        });
      }
      if (raw.skillAbilities && typeof raw.skillAbilities === "object") {
        Object.keys(raw.skillAbilities).forEach(function (skill) {
          if (SKILL_NAMES.indexOf(skill) === -1) return;
          var ids = raw.skillAbilities[skill];
          if (Array.isArray(ids)) {
            state.skillAbilities[skill] = ids.filter(function (id) {
              return typeof id === "string" && id;
            }).slice(0, 2);
          }
        });
      }
      if (Array.isArray(raw.combatTraining)) {
        state.combatTraining = raw.combatTraining.filter(function (name) {
          return typeof name === "string" && name;
        });
      }
      if (raw.abilityChoices && typeof raw.abilityChoices === "object") {
        Object.keys(raw.abilityChoices).forEach(function (abilityId) {
          if (typeof raw.abilityChoices[abilityId] === "string") {
            state.abilityChoices[abilityId] = raw.abilityChoices[abilityId];
          }
        });
      }
      if (isFinite(Number(raw.armorBonus))) {
        state.armorBonus = Number(raw.armorBonus);
      }
      if (Array.isArray(raw.weapons)) {
        state.weapons = raw.weapons.filter(function (weapon) {
          return weapon && typeof weapon.name === "string" && weapon.name;
        }).map(function (weapon) {
          return {
            name: weapon.name,
            skill: String(weapon.skill || ""),
            limit: String(weapon.limit || ""),
            damage: String(weapon.damage || ""),
            tags: String(weapon.tags || "")
          };
        });
      }
      state.headgear = !!raw.headgear;
      if (state.mutation === "Junker") state.origin = "";
      return state;
    }

    var creationDraft = null;
    try {
      creationDraft = JSON.parse(window.localStorage.getItem(CREATION_KEY) || "null");
    } catch (error) {
      creationDraft = null;
    }
    var creation = normalizeCreationState(creationDraft);
    if (!creationDraft && selected) {
      creation.archetype = selected.slug;
      creation.attributes = suggestedAttributeValues(selected);
    }

    var mutationEntries = RULES ? RULES.mutations : [];
    var originEntries = RULES ? RULES.origins : [];
    var archetypeEntries = RULES ? RULES.archetypes : [];

    function creationMutationEntry() {
      return RULES ? RULES.getMutation(creation.mutation) : null;
    }

    function creationOriginEntry() {
      return RULES ? RULES.getOrigin(creation.origin) : null;
    }

    function creationArchetypeEntry() {
      return RULES ? RULES.getArchetype(creation.archetype) : null;
    }

    function isJunker() {
      var mutation = creationMutationEntry();
      return !!(mutation && mutation.rules.skipsOrigin) || creation.mutation === "Junker";
    }

    function saveCreationDraft() {
      try {
        window.localStorage.setItem(CREATION_KEY, JSON.stringify(creation));
      } catch (error) {
        /* Local storage can be unavailable in private mode. */
      }
    }

    function creationReasonOption() {
      if (RULES) {
        var ruleReason = RULES.getReason(creation.reason);
        if (ruleReason) {
          return {
            id: ruleReason.id,
            name: ruleReason.name,
            attr: ruleReason.attribute,
            attrName: ruleReason.attributeLabel,
            prompt: ruleReason.prompt || ""
          };
        }
      }
      return REASON_OPTIONS.find(function (reason) {
        return reason.name === creation.reason;
      }) || null;
    }

    function creationFinalAttributes() {
      if (RULES) return RULES.finalAttributes(creation.attributes, creation.reason);
      var values = {};
      ATTR_KEYS.forEach(function (key) {
        var value = Number(creation.attributes[key]);
        values[key] = isFinite(value) ? value : 0;
      });
      var reason = creationReasonOption();
      if (reason && values[reason.attr] !== undefined) values[reason.attr] += 1;
      return values;
    }

    function creationSkillBudget() {
      if (RULES) return RULES.trainingBreakdown(creation).total;
      return creation.reason ? 2 : 0;
    }

    function creationSkillUsed() {
      return SKILL_NAMES.reduce(function (total, skill) {
        return total + (Number(creation.skills[skill]) || 0);
      }, 0);
    }

    function creationAutoSkillMinimum(skill) {
      var origin = creationOriginEntry();
      return origin && origin.training && origin.training.skill === skill ? 1 : 0;
    }

    function seedCreationTraining() {
      SKILL_NAMES.forEach(function (skill) { creation.skills[skill] = 0; });
      creation.skillAbilities = {};
      var origin = creationOriginEntry();
      if (origin && origin.training.skill &&
          SKILL_NAMES.indexOf(origin.training.skill) !== -1) {
        creation.skills[origin.training.skill] = 1;
      }
    }

    function creationCombatTraining() {
      if (RULES) {
        var combat = RULES.combatTrainingFor(creation);
        var parts = [combat.summary];
        if (combat.granted.length) parts.push("Granted: " + combat.granted.join(", "));
        combat.notes.forEach(function (note) { parts.push(note); });
        return parts.filter(Boolean).join(" · ");
      }
      return "";
    }

    function weaponSize(weapon) {
      if (RULES) return RULES.weaponSize(weapon);
      return /\bSMALL\b/i.test(String(weapon.tags || "")) ? "small" : "large";
    }

    function weaponIsHeavy(weapon) {
      if (RULES) return RULES.weaponIsHeavy(weapon);
      return /\bHEAVY\b/i.test(String(weapon.tags || ""));
    }

    function creationWeaponCounts() {
      var counts = { large: 0, small: 0 };
      creation.weapons.forEach(function (weapon) {
        counts[weaponSize(weapon)] += 1;
      });
      return counts;
    }

    function creationWeaponsValid() {
      if (RULES) {
        return RULES.weaponsValid(creation.weapons, creation.loadout,
          creationFinalAttributes().BOD).ok;
      }
      var counts = creationWeaponCounts();
      return creation.loadout === "small"
        ? counts.large === 0 && counts.small === 3
        : counts.large === 1 && counts.small === 1;
    }

    function creationWeaponsMessage() {
      if (RULES) {
        return RULES.weaponsValid(creation.weapons, creation.loadout,
          creationFinalAttributes().BOD).message;
      }
      return creation.loadout === "small"
        ? "Choose exactly 3 Small weapons."
        : "Choose exactly 1 Large weapon and 1 Small weapon.";
    }

    function creationWeaponLimit() {
      if (RULES) {
        var pattern = RULES.loadoutPattern(creation.loadout);
        return pattern.label + " · " + pattern.detail;
      }
      return creation.loadout === "small"
        ? "3 Small weapons · 4 relevant Mags"
        : "1 Large weapon + 1 Small weapon · 3 relevant Mags";
    }

    function creationArmorOptions() {
      if (RULES) {
        return RULES.armorOptions(creationSelection()).map(function (option) {
          return [option.value, option.label];
        });
      }
      var attributes = creationFinalAttributes();
      var options = [["1", "Light armor (Armor 1)"]];
      if (attributes.BOD >= 1) options.push(["2", "Medium armor (Armor 2)"]);
      if (creation.origin === "Hired Gun" && attributes.BOD >= 2) {
        options.push(["4", "Heavy armor (Armor 4)"]);
      }
      return options;
    }

    function normalizedArmor() {
      if (RULES) {
        var ruleOption = RULES.normalizedArmor(creationSelection(), creation.armor);
        if (ruleOption) {
          creation.armor = ruleOption.value;
          creation.armorBonus = ruleOption.bonusArmor || 0;
          return ruleOption.value;
        }
      }
      var allowed = creationArmorOptions().map(function (entry) { return entry[0]; });
      return allowed.indexOf(String(creation.armor)) !== -1 ? String(creation.armor) : "1";
    }

    function armorLabel(value) {
      var labels = {
        "0": "None",
        "1": "Light",
        "2": "Medium",
        "3": "Natural",
        "4": "Heavy / powered"
      };
      return labels[String(value)] || "Light";
    }

    function creationAttributesValid() {
      if (RULES) return RULES.attributesValid(creation.attributes).valid;
      var total = 0;
      var valid = true;
      ATTR_KEYS.forEach(function (key) {
        var value = Number(creation.attributes[key]);
        if (!isFinite(value) || value < 0 || value > 4 || Math.floor(value) !== value) valid = false;
        total += isFinite(value) ? value : 0;
      });
      return valid && total === 10;
    }

    function creationFirstProblem() {
      if (!creation.mutation) return { step: 1, message: "Choose a mutation before continuing." };
      if (!isJunker() && !creation.origin) {
        return { step: 2, message: "Choose an origin, or a Junker mutation to skip it." };
      }
      if (!creation.reason) return { step: 3, message: "Choose a reason before continuing." };
      if (!creation.archetype) return { step: 4, message: "Choose an archetype before continuing." };
      if (RULES) {
        var choiceProblems = RULES.abilityChoiceProblems(creation);
        if (choiceProblems.length) return { step: 4, message: choiceProblems[0] };
        var trainingProblems = RULES.trainingProblems(creation);
        if (trainingProblems.length) return { step: 5, message: trainingProblems[0] };
      }
      if (!creationAttributesValid()) {
        return { step: 6, message: "Assign exactly 10 points, with every attribute between 0 and 4." };
      }
      if (!creationWeaponsValid()) return { step: 7, message: creationWeaponsMessage() };
      return null;
    }

    function creationStepDone(index) {
      switch (CREATION_STEPS[index].id) {
        case "name": return !!creation.name.trim();
        case "mutation": return !!creation.mutation;
        case "origin": return isJunker() || !!creation.origin;
        case "reason": return !!creation.reason;
        case "archetype": return !!creation.archetype &&
          (!RULES || RULES.abilityChoiceProblems(creation).length === 0);
        case "training": return creationSkillUsed() > 0 &&
          (!RULES || RULES.trainingProblems(creation).length === 0);
        case "attributes": return !!creation.archetype && creationAttributesValid();
        case "loadout": return creationWeaponsValid();
        default: return false;
      }
    }

    var creationPanel = make("details", "creation-panel");
    var creationSummary = make("summary", "creation-panel__summary");
    creationSummary.appendChild(make("span", "creation-panel__title", "Step-by-step character creation"));
    var creationSummaryMeta = make("span", "creation-panel__meta",
      "9 steps · mutation → origin → reason → archetype → training → attributes → loadout → review");
    creationSummary.appendChild(creationSummaryMeta);
    creationPanel.appendChild(creationSummary);

    var creationBodyEl = make("div", "creation-panel__body");
    var creationIntro = make("div", "creation-intro");
    creationIntro.appendChild(make("p", "",
      "Answer each prompt in the order the book presents them. The guide fills in abilities, " +
      "skill ranks, gear, and derived stats. Your sheet changes only when you press Create cartographer."));
    creationIntro.appendChild(make("p", "creation-note",
      "Already have a sheet? It stays as it is until you create a new cartographer. " +
      "You can also import an existing character JSON to skip the guide."));
    var creationImportInput = make("input");
    creationImportInput.type = "file";
    creationImportInput.accept = "application/json,.json";
    creationImportInput.hidden = true;
    creationImportInput.setAttribute("aria-label", "Import a character JSON");
    creationImportInput.addEventListener("change", function () {
      importCharacterFile(creationImportInput.files && creationImportInput.files[0]);
      creationImportInput.value = "";
    });
    creationIntro.appendChild(creationImportInput);
    var creationImportButton = make("button", "button button--tiny creation-import",
      "Import character JSON");
    creationImportButton.type = "button";
    creationImportButton.addEventListener("click", function () {
      creationImportInput.click();
    });
    creationIntro.appendChild(creationImportButton);
    var creationBackToSheet = make("button", "button button--tiny button--ghost creation-back",
      "Back to saved sheet");
    creationBackToSheet.type = "button";
    creationBackToSheet.hidden = true;
    creationBackToSheet.addEventListener("click", function () {
      if (savedSheetExists()) enterPlayMode();
    });
    creationIntro.appendChild(creationBackToSheet);
    creationBodyEl.appendChild(creationIntro);

    var creationProgress = make("ol", "creation-progress");
    var creationProgressButtons = [];
    CREATION_STEPS.forEach(function (step, index) {
      var item = make("li", "creation-progress__item");
      var button = make("button", "creation-progress__step", (index + 1) + ". " + step.label);
      button.type = "button";
      button.addEventListener("click", function () { goToStep(index, true); });
      item.appendChild(button);
      creationProgress.appendChild(item);
      creationProgressButtons.push(button);
    });
    creationBodyEl.appendChild(creationProgress);

    var creationStepEl = make("div", "creation-step");
    creationStepEl.id = "creation-step";

    var creationStatus = make("p", "creation-status");
    creationStatus.setAttribute("role", "status");
    creationStatus.setAttribute("aria-live", "polite");

    var creationNav = make("div", "creation-nav");
    var creationRestart = make("button", "button button--ghost", "Start over");
    creationRestart.type = "button";
    var creationNavButtons = make("div", "creation-nav__buttons");
    var creationBack = make("button", "button button--ghost", "Back");
    creationBack.type = "button";
    var creationNext = make("button", "button", "Next");
    creationNext.type = "button";
    creationNavButtons.appendChild(creationBack);
    creationNavButtons.appendChild(creationNext);
    creationNav.appendChild(creationRestart);
    creationNav.appendChild(creationNavButtons);

    var creationWorkbench = make("div", "creation-workbench");
    var creationMain = make("div", "creation-main");
    creationMain.appendChild(creationStepEl);
    creationMain.appendChild(creationStatus);
    creationMain.appendChild(creationNav);
    var creationDossier = make("aside", "creation-dossier");
    creationDossier.setAttribute("aria-label", "Your cartographer so far");
    creationWorkbench.appendChild(creationMain);
    creationWorkbench.appendChild(creationDossier);
    creationBodyEl.appendChild(creationWorkbench);
    creationPanel.appendChild(creationBodyEl);

    function setCreationStatus(message, kind) {
      creationStatus.textContent = message || "";
      creationStatus.dataset.kind = kind || "";
    }

    function refreshCreationProgress() {
      creationProgressButtons.forEach(function (button, index) {
        if (index === creation.step) button.setAttribute("aria-current", "step");
        else button.removeAttribute("aria-current");
        if (creationStepDone(index)) button.classList.add("is-done");
        else button.classList.remove("is-done");
      });
      renderCreationDossier();
    }

    function renderCreationDossier() {
      if (!creationDossier) return;
      creationDossier.replaceChildren();
      var header = make("div", "creation-dossier__head");
      header.appendChild(make("p", "creation-dossier__kicker", "Your cartographer"));
      header.appendChild(make("h3", "creation-dossier__name",
        creation.name.trim() || "Unnamed cartographer"));
      creationDossier.appendChild(header);

      var mutation = creationMutationEntry();
      var origin = creationOriginEntry();
      var reason = creationReasonOption();
      var archetype = creationArchetypeEntry();
      var identity = make("dl", "creation-dossier__facts");
      [
        ["Mutation", mutation ? mutation.displayName : "—"],
        ["Origin", isJunker() ? "Junker (no Origin)" : (origin ? origin.displayName : "—")],
        ["Reason", reason ? reason.name + " (+1 " + reason.attr + ")" : "—"],
        ["Archetype", archetype ? archetype.displayName : "—"]
      ].forEach(function (entry) {
        var row = make("div", "creation-dossier__fact");
        row.appendChild(make("dt", "", entry[0]));
        row.appendChild(make("dd", "", entry[1]));
        identity.appendChild(row);
      });
      creationDossier.appendChild(identity);

      var derived = creationDerived();
      if (derived) {
        var attrs = make("div", "creation-dossier__stats");
        ATTR_KEYS.forEach(function (key) {
          var stat = make("span", "creation-dossier__stat");
          stat.appendChild(make("span", "creation-dossier__stat-key", key));
          stat.appendChild(make("strong", "creation-dossier__stat-value",
            String(derived.attributes[key])));
          attrs.appendChild(stat);
        });
        creationDossier.appendChild(attrs);
        var derivedLine = make("p", "creation-dossier__derived",
          "Fatigue " + (derived.fatigue === null ? "—" : derived.fatigue) +
          " · Defense " + derived.defense +
          " · Stress " + derived.stressThreshold +
          (derived.armor ? " · " + derived.armor.label : ""));
        creationDossier.appendChild(derivedLine);
      }

      var used = creationSkillUsed();
      var budget = creationSkillBudget();
      var training = make("div", "creation-dossier__section");
      training.appendChild(make("h4", "creation-dossier__title",
        "Training · " + used + " / " + budget + " ranks"));
      var skillLines = SKILL_NAMES.filter(function (skill) {
        return (creation.skills[skill] || 0) > 0;
      }).map(function (skill) {
        var chosen = (creation.skillAbilities[skill] || []).length;
        return skill + " " + creation.skills[skill] +
          (chosen ? " · " + chosen + " ability" + (chosen === 1 ? "" : "ies") : "");
      });
      if (skillLines.length) {
        var skillList = make("ul", "creation-dossier__list");
        skillLines.forEach(function (line) { skillList.appendChild(make("li", "", line)); });
        training.appendChild(skillList);
      } else {
        training.appendChild(make("p", "creation-note", "No skill ranks assigned yet."));
      }
      var combat = RULES ? RULES.combatTrainingFor(creation) : null;
      if (combat) {
        var combatNames = unique((combat.chosen || []).concat(combat.skills || [], combat.granted || []));
        if (combatNames.length) {
          training.appendChild(make("p", "creation-dossier__note",
            "Combat: " + combatNames.join(" · ")));
        }
      }
      creationDossier.appendChild(training);

      var abilities = creationAbilities();
      var abilitySection = make("div", "creation-dossier__section");
      abilitySection.appendChild(make("h4", "creation-dossier__title",
        "Abilities · " + abilities.length + " picked"));
      if (abilities.length) {
        var abilityList = make("div", "creation-dossier__abilities");
        abilities.forEach(function (ability) {
          var item = make("div", "creation-dossier__ability");
          var top = make("div", "creation-dossier__ability-top");
          top.appendChild(make("strong", "", ability.displayName || ability.name));
          top.appendChild(make("span", "creation-dossier__ability-type",
            ability.type || ability.kind || "Ability"));
          item.appendChild(top);
          if (ability.chosenOption) {
            item.appendChild(make("p", "creation-dossier__ability-option",
              "Chosen: " + (ability.chosenOption.displayName || ability.chosenOption.name)));
          }
          if (ability.category === "skill") {
            item.appendChild(make("p", "creation-dossier__ability-source",
              "Skill · " + ability.skill));
          }
          abilityList.appendChild(item);
        });
        abilitySection.appendChild(abilityList);
      } else {
        abilitySection.appendChild(make("p", "creation-note",
          "Choose a mutation, origin, and archetype to see their abilities."));
      }
      creationDossier.appendChild(abilitySection);

      var loadout = make("div", "creation-dossier__section");
      loadout.appendChild(make("h4", "creation-dossier__title", "Loadout"));
      var armor = derived && derived.armor ? derived.armor.label : armorLabel(creation.armor);
      loadout.appendChild(make("p", "creation-dossier__note", armor +
        (creation.headgear ? " · Headgear" : "")));
      if (creation.weapons.length) {
        loadout.appendChild(make("p", "creation-dossier__note",
          creation.weapons.map(function (weapon) { return weapon.name; }).join(" · ")));
      } else {
        loadout.appendChild(make("p", "creation-note", "No weapons selected yet."));
      }
      creationDossier.appendChild(loadout);
    }

    function goToStep(index, focus) {
      creation.step = Math.max(0, Math.min(CREATION_STEPS.length - 1, Number(index) || 0));
      saveCreationDraft();
      renderCreationStep(focus);
      if (!creationPanel.open) creationPanel.open = true;
    }

    function renderCreationStep(focus) {
      var step = CREATION_STEPS[creation.step] || CREATION_STEPS[0];
      creationStepEl.replaceChildren();
      var title = make("h3", "creation-step__title", step.title);
      title.id = "creation-step-title";
      title.tabIndex = -1;
      creationStepEl.setAttribute("aria-labelledby", "creation-step-title");
      creationStepEl.appendChild(title);
      var renderers = {
        name: renderCreationNameStep,
        mutation: renderCreationMutationStep,
        origin: renderCreationOriginStep,
        reason: renderCreationReasonStep,
        archetype: renderCreationArchetypeStep,
        training: renderCreationTrainingStep,
        attributes: renderCreationAttributesStep,
        loadout: renderCreationLoadoutStep,
        review: renderCreationReviewStep
      };
      (renderers[step.id] || renderCreationNameStep)(creationStepEl);
      creationIntro.hidden = creation.step !== 0;
      creationBack.disabled = creation.step === 0;
      creationNext.textContent = creation.step === CREATION_STEPS.length - 1
        ? "Create cartographer"
        : "Next";
      creationSummaryMeta.textContent = "Step " + (creation.step + 1) + " of " +
        CREATION_STEPS.length + " · " + step.label;
      setCreationStatus("");
      refreshCreationProgress();
      if (focus) title.focus();
    }

    function creationRadioCard(name, value, checked, title, meta, lines, onChange) {
      var label = make("label", "creation-option");
      var input = make("input", "creation-option__input");
      input.type = "radio";
      input.name = name;
      input.value = value;
      input.checked = !!checked;
      input.addEventListener("change", function () {
        if (input.checked) onChange(value);
      });
      label.appendChild(input);
      var body = make("span", "creation-option__body");
      body.appendChild(make("span", "creation-option__title", title));
      if (meta) body.appendChild(make("span", "creation-option__meta", meta));
      (lines || []).forEach(function (line) {
        if (line) body.appendChild(make("span", "creation-option__line", line));
      });
      label.appendChild(body);
      return label;
    }

    function creationFieldset(legendText) {
      var fieldset = make("fieldset", "creation-fieldset");
      fieldset.appendChild(make("legend", "visually-hidden", legendText));
      return fieldset;
    }

    function abilityNameSummary(entry) {
      if (!entry || !entry.abilities.length) return "";
      var names = entry.abilities.map(function (ability) {
        return ability.displayName;
      });
      var shown = names.slice(0, 3).join(" · ");
      return names.length > 3 ? shown + " · +" + (names.length - 3) + " more" : shown;
    }

    function renderAbilityEntries(container, title, abilities, emptyText, opts) {
      var panel = make("div", "creation-detail");
      panel.appendChild(make("h4", "creation-detail__title", title));
      if (!abilities || !abilities.length) {
        panel.appendChild(make("p", "creation-note", emptyText || "No abilities."));
      } else {
        abilities.forEach(function (ability) {
          panel.appendChild(abilityCard(ability, {
            skipOptions: !!(opts && opts.skipChoiceOptions && ability.chooseAtCreation)
          }));
        });
      }
      container.appendChild(panel);
      return panel;
    }

    function renderEntryDetails(container, entry, kind) {
      if (!entry) return;
      if (entry.summary) {
        container.appendChild(make("p", "creation-detail__summary", entry.summary));
      }
      renderAbilityEntries(container,
        entry.displayName + " abilities", entry.abilities,
        "This " + kind + " has no listed abilities.");
      if (entry.traits && entry.traits.length) {
        var traits = make("div", "creation-detail");
        traits.appendChild(make("h4", "creation-detail__title", "Traits"));
        var list = make("ul", "creation-detail__list");
        entry.traits.forEach(function (trait) {
          list.appendChild(make("li", "", trait));
        });
        traits.appendChild(list);
        container.appendChild(traits);
      }
      if (entry.gear && entry.gear.length) {
        var gear = make("div", "creation-detail");
        gear.appendChild(make("h4", "creation-detail__title", "Starting gear"));
        var gearList = make("ul", "creation-detail__list");
        entry.gear.forEach(function (line) {
          gearList.appendChild(make("li", "", line));
        });
        gear.appendChild(gearList);
        container.appendChild(gear);
      }
      if (entry.rules) {
        var ruleNotes = [];
        if (entry.rules.skipsOrigin) ruleNotes.push("Does not choose an Origin.");
        if (entry.rules.largeWeaponsHeavy) ruleNotes.push("Treats all Large weapons as Heavy.");
        if (entry.rules.cannotWearArmor) ruleNotes.push("Cannot benefit from worn armor.");
        if (entry.rules.noArmorBodyRequirement) ruleNotes.push("No BOD restriction for wearing armor.");
        if (entry.rules.stressThresholdBonus) {
          ruleNotes.push("Stress Threshold +" + entry.rules.stressThresholdBonus + ".");
        }
        if (entry.rules.lootBonus) ruleNotes.push("Loot rolls +" + entry.rules.lootBonus + ".");
        if (entry.rules.extraInventory) ruleNotes.push("+" + entry.rules.extraInventory + " Inventory slots.");
        if (ruleNotes.length) {
          var notes = make("div", "creation-detail");
          notes.appendChild(make("h4", "creation-detail__title", "Rules"));
          var noteList = make("ul", "creation-detail__list");
          ruleNotes.forEach(function (note) { noteList.appendChild(make("li", "", note)); });
          notes.appendChild(noteList);
          container.appendChild(notes);
        }
      }
    }

    function pruneAbilityChoices() {
      var valid = {};
      [creationMutationEntry(), creationOriginEntry(), creationArchetypeEntry()].forEach(function (entry) {
        if (!entry) return;
        entry.abilities.forEach(function (ability) {
          if (!ability.chooseAtCreation || !ability.options.length) return;
          var choice = creation.abilityChoices[ability.id];
          var match = ability.options.find(function (option) {
            return option.id === choice ||
              (choice && option.name.toLowerCase() === String(choice).toLowerCase());
          });
          if (match) valid[ability.id] = match.id;
        });
      });
      creation.abilityChoices = valid;
    }

    function renderAbilityChoice(container, ability) {
      var fieldset = make("fieldset", "creation-fieldset creation-choice");
      fieldset.appendChild(make("legend", "creation-detail__title",
        "Choose one · " + ability.displayName));
      var grid = make("div", "creation-options creation-options--inline");
      ability.options.forEach(function (option) {
        var label = make("label", "creation-option");
        var input = make("input", "creation-option__input");
        input.type = "radio";
        input.name = "creation-choice-" + slugify(ability.id);
        input.value = option.id;
        input.checked = creation.abilityChoices[ability.id] === option.id ||
          (creation.abilityChoices[ability.id] &&
           String(creation.abilityChoices[ability.id]).toLowerCase() === option.name.toLowerCase());
        input.addEventListener("change", function () {
          if (!input.checked) return;
          creation.abilityChoices[ability.id] = option.id;
          saveCreationDraft();
          refreshCreationProgress();
          renderCreationDossier();
          setCreationStatus("Chosen " + ability.displayName + ": " +
            option.displayName + ".", "ok");
        });
        label.appendChild(input);
        var body = make("span", "creation-option__body");
        body.appendChild(make("span", "creation-option__title", option.displayName));
        body.appendChild(make("span", "creation-option__line", option.text));
        label.appendChild(body);
        grid.appendChild(label);
      });
      fieldset.appendChild(grid);
      container.appendChild(fieldset);
    }

    function creationSelection() {
      return {
        mutation: creation.mutation,
        origin: creation.origin,
        reason: creation.reason,
        archetype: creation.archetype,
        attributes: creation.attributes,
        skills: creation.skills,
        skillAbilities: creation.skillAbilities,
        combatTraining: creation.combatTraining,
        abilityChoices: creation.abilityChoices
      };
    }

    function creationAbilities() {
      return RULES ? RULES.abilitiesFor(creationSelection()) : [];
    }

    function creationDerived() {
      if (RULES) return RULES.derive(creationSelection(), creation.armor);
      return null;
    }

    function syncCreationSkillAbilities() {
      Object.keys(creation.skillAbilities).forEach(function (skill) {
        var rank = creation.skills[skill] || 0;
        var valid = (creation.skillAbilities[skill] || []).filter(function (id) {
          var ability = RULES && RULES.getAbility(id);
          return ability && ability.category === "skill" && ability.skill === skill;
        }).slice(0, rank);
        if (valid.length) creation.skillAbilities[skill] = valid;
        else delete creation.skillAbilities[skill];
      });
    }

    function renderCombatTrainingSection(container) {
      if (!RULES) return;
      var combat = RULES.combatTrainingFor(creation);
      var panel = make("div", "creation-detail");
      panel.appendChild(make("h4", "creation-detail__title", "Combat training"));
      panel.appendChild(make("p", "creation-note", combat.summary));
      if (combat.granted.length) {
        panel.appendChild(make("p", "creation-note",
          "Granted: " + combat.granted.join(", ")));
      }
      combat.notes.forEach(function (note) {
        panel.appendChild(make("p", "creation-note", note));
      });

      if (combat.mode === "choice") {
        var pool = combat.pool.filter(function (name) {
          return combat.granted.indexOf(name) === -1;
        });
        creation.combatTraining = unique((creation.combatTraining || []).filter(function (name) {
          return pool.indexOf(name) !== -1;
        })).slice(0, combat.count);
        var grid = make("div", "combat-training-list");
        var inputs = [];
        function refreshCombatChoices() {
          var chosen = creation.combatTraining || [];
          inputs.forEach(function (input) {
            input.checked = chosen.indexOf(input.value) !== -1;
            input.disabled = !input.checked && chosen.length >= combat.count;
          });
        }
        pool.forEach(function (name) {
          var label = make("label", "combat-training");
          var input = make("input");
          input.type = "checkbox";
          input.value = name;
          input.addEventListener("change", function () {
            var chosen = (creation.combatTraining || []).slice();
            if (input.checked) {
              if (chosen.length >= combat.count) {
                input.checked = false;
                setCreationStatus("You may choose only " + combat.count + " combat skills.",
                  "error");
                return;
              }
              chosen.push(name);
            } else {
              chosen = chosen.filter(function (value) { return value !== name; });
            }
            creation.combatTraining = unique(chosen);
            saveCreationDraft();
            refreshCombatChoices();
            refreshCreationProgress();
            renderCreationDossier();
            setCreationStatus("");
          });
          label.appendChild(input);
          label.appendChild(make("span", "", name));
          var skill = RULES.combatSkills.find(function (candidate) {
            return candidate.name === name;
          });
          label.appendChild(make("span", "combat-training__attr",
            skill ? skill.attribute : ""));
          grid.appendChild(label);
          inputs.push(input);
        });
        refreshCombatChoices();
        panel.appendChild(grid);
      } else {
        var fixed = unique((combat.skills || []).concat(combat.granted));
        if (fixed.length) {
          var chips = make("div", "creation-meters");
          fixed.forEach(function (name) {
            chips.appendChild(make("span", "creation-meter", name));
          });
          panel.appendChild(chips);
        }
      }
      container.appendChild(panel);
    }

    function renderSkillAbilityChoices(container) {
      if (!RULES) return;
      var panel = make("div", "creation-detail creation-skill-abilities");
      panel.appendChild(make("h4", "creation-detail__title", "Training abilities"));
      var choices = RULES.skillChoicesFor(creation);
      if (!choices.length) {
        panel.appendChild(make("p", "creation-note",
          "Raise a skill rank to choose its training ability."));
        container.appendChild(panel);
        return;
      }
      choices.forEach(function (entry) {
        var block = make("div", "skill-ability-block");
        var head = make("div", "skill-ability-block__head");
        head.appendChild(make("h4", "skill-ability-block__title",
          entry.skill.displayName + " · rank " + entry.rank));
        head.appendChild(make("span", "chip",
          entry.chosen.length + " / " + entry.rank + " chosen"));
        block.appendChild(head);
        block.appendChild(make("p", "creation-note", entry.skill.description));
        entry.abilities.forEach(function (ability) {
          block.appendChild(renderSkillChoiceCard(entry, ability, function () {
            container.replaceChildren();
            renderSkillAbilityChoices(container);
          }));
        });
        panel.appendChild(block);
      });
      container.appendChild(panel);
    }

    function renderSkillChoiceCard(entry, ability, refresh) {
      var checked = entry.chosen.indexOf(ability.id) !== -1;
      var disabled = !checked && entry.chosen.length >= entry.rank;
      var card = make("article", "ability-card ability-card--selectable " +
        "ability-card--" + (ability.kind || "active"));
      var head = make("div", "ability-card__head");
      var label = make("label", "ability-choice");
      var input = make("input");
      input.type = "checkbox";
      input.checked = checked;
      input.disabled = disabled;
      input.addEventListener("change", function () {
        var chosen = (creation.skillAbilities[entry.skill.name] || []).slice();
        if (input.checked) {
          if (chosen.length >= entry.rank) {
            input.checked = false;
            setCreationStatus(entry.skill.name + " has only " + entry.rank +
              " rank" + (entry.rank === 1 ? "" : "s") + " to spend.", "error");
            return;
          }
          chosen.push(ability.id);
        } else {
          chosen = chosen.filter(function (id) { return id !== ability.id; });
        }
        creation.skillAbilities[entry.skill.name] = unique(chosen).slice(0, entry.rank);
        saveCreationDraft();
        refresh();
        refreshCreationProgress();
        renderCreationDossier();
        setCreationStatus("");
      });
      label.appendChild(input);
      label.appendChild(make("span", "", ability.displayName || ability.name));
      head.appendChild(label);
      head.appendChild(make("span", "chip chip--type", ability.type || "Ability"));
      card.appendChild(head);
      card.appendChild(make("p", "ability-card__source", abilitySourceLabel(ability)));
      card.appendChild(make("p", "ability-card__description",
        ability.description || ability.summary || ""));
      appendAbilityDetails(card, ability);
      return card;
    }

    function renderCreationNameStep(container) {
      container.appendChild(make("p", "creation-step__hint",
        "A name or handle is enough. You can leave it blank and fill it in later."));
      var field = make("label", "field creation-name-field");
      field.appendChild(make("span", "field__label", "Cartographer name"));
      var input = sheetInput("creation-name", "text", "Who is left?", creation.name);
      input.id = "creation-name";
      input.addEventListener("input", function () {
        creation.name = input.value;
        saveCreationDraft();
        refreshCreationProgress();
      });
      field.appendChild(input);
      field.appendChild(make("span", "field__hint",
        "Surnames are optional in the Blackout; a handle works just as well."));
      container.appendChild(field);
      container.appendChild(el("a", "button button--ghost", "Read the quickstart guide",
        chapterHref("quickstart-guide")));
    }

    function renderCreationMutationStep(container) {
      container.appendChild(make("p", "creation-step__hint",
        "A mutation is what kind of freak your cartographer has become. " +
        "Every ability below is a separate entry you can read before choosing."));
      var fieldset = creationFieldset("Mutation");
      var grid = make("div", "creation-options");
      var details = make("div", "creation-selection-detail");
      function refreshDetails() {
        details.replaceChildren();
        var entry = creationMutationEntry();
        if (entry) renderEntryDetails(details, entry, "mutation");
      }
      mutationEntries.forEach(function (entry) {
        var title = entry.displayName;
        grid.appendChild(creationRadioCard(
          "creation-mutation", title, creation.mutation === title, title,
          abilityNameSummary(entry) || "Mutation",
          [entry.summary],
          function (value) {
            creation.mutation = value;
            if (entry.rules.skipsOrigin) {
              creation.origin = "";
              seedCreationTraining();
            }
            pruneAbilityChoices();
            saveCreationDraft();
            refreshDetails();
            refreshCreationProgress();
            renderCreationDossier();
          }
        ));
      });
      fieldset.appendChild(grid);
      container.appendChild(fieldset);
      container.appendChild(details);
      refreshDetails();
      container.appendChild(el("a", "button button--ghost", "Read Mutations and More",
        chapterHref("mutations-and-more")));
    }

    function originTrainingLine(entry) {
      if (!entry) return "Origin";
      if (entry.training.flexible) {
        return "Training: any " + entry.training.ranks + " non-combat skills";
      }
      if (entry.training.skill) return "Training: " + entry.training.skill;
      if (entry.training.combatSkill) return "Training: " + entry.training.combatSkill;
      return "Origin";
    }

    function renderCreationOriginStep(container) {
      if (isJunker()) {
        container.appendChild(make("p", "creation-step__hint",
          "Junkers do not choose an Origin. Their created-soldier training and built-in gear " +
          "are part of the Junker mutation."));
        container.appendChild(make("p", "creation-notice", "Origin skipped · Junker"));
        container.appendChild(el("a", "button button--ghost", "Read the Junker mutation",
          chapterHref("mutations-and-more/junker")));
        return;
      }
      container.appendChild(make("p", "creation-step__hint",
        "Your Origin is what your cartographer did before the Blackout. " +
        "It grants a trained skill, one or more abilities, and sometimes starting gear. " +
        "Choosing an origin resets training ranks."));
      var fieldset = creationFieldset("Origin");
      var grid = make("div", "creation-options");
      var details = make("div", "creation-selection-detail");
      function refreshDetails() {
        details.replaceChildren();
        var entry = creationOriginEntry();
        if (entry) renderEntryDetails(details, entry, "origin");
      }
      originEntries.forEach(function (entry) {
        var title = entry.displayName;
        var abilitySummary = abilityNameSummary(entry);
        grid.appendChild(creationRadioCard(
          "creation-origin", title, creation.origin === title, title,
          originTrainingLine(entry) + (abilitySummary ? " · " + abilitySummary : ""),
          [entry.summary],
          function (value) {
            creation.origin = value;
            seedCreationTraining();
            pruneAbilityChoices();
            saveCreationDraft();
            refreshDetails();
            refreshCreationProgress();
            renderCreationDossier();
          }
        ));
      });
      fieldset.appendChild(grid);
      container.appendChild(fieldset);
      container.appendChild(details);
      refreshDetails();
      container.appendChild(el("a", "button button--ghost", "Read Origins", chapterHref("origins")));
    }

    function renderCreationReasonStep(container) {
      container.appendChild(make("p", "creation-step__hint",
        "Every cartographer has a Reason: a call to action that grants +1 to one attribute " +
        "and 2 ranks of non-combat training. Acting on it can also relieve 1 Stress. " +
        "The book encourages writing your own Reason."));
      var fieldset = creationFieldset("Reason");
      var grid = make("div", "creation-options");
      reasonOptions.forEach(function (reason) {
        grid.appendChild(creationRadioCard(
          "creation-reason", reason.name, creation.reason === reason.name, reason.name,
          "+1 " + reason.attributeLabel + " (" + reason.attribute + ")",
          [reason.prompt || "Act on this Reason to relieve 1 Stress."],
          function (value) {
            creation.reason = value;
            saveCreationDraft();
            refreshCreationProgress();
            renderCreationDossier();
          }
        ));
      });
      fieldset.appendChild(grid);
      container.appendChild(fieldset);
      container.appendChild(make("p", "creation-note",
        "For a custom Reason, pick the attribute bonus it should grant and note the wording on your sheet."));
      container.appendChild(el("a", "button button--ghost", "Read the Reason rules", chapterHref("reason")));
    }

    function renderCreationArchetypeStep(container) {
      container.appendChild(make("p", "creation-step__hint",
        "Your Archetype is the defining mechanical feature of the character. " +
        "It sets maximum Fatigue, combat training, and in-combat abilities. " +
        "Its quick-start array can fill in attributes for you."));
      var fieldset = creationFieldset("Archetype");
      var grid = make("div", "creation-options");
      var details = make("div", "creation-selection-detail");
      function refreshDetails() {
        details.replaceChildren();
        var entry = creationArchetypeEntry();
        if (!entry) return;
        var panel = make("div", "creation-detail");
        panel.appendChild(make("h4", "creation-detail__title",
          entry.displayName + " abilities"));
        entry.abilities.forEach(function (ability) {
          panel.appendChild(abilityCard(ability, {
            skipOptions: ability.chooseAtCreation
          }));
          if (ability.chooseAtCreation && ability.options.length) {
            renderAbilityChoice(panel, ability);
          }
        });
        details.appendChild(panel);
      }
      archetypeEntries.forEach(function (archetype) {
        var fatigue = archetype.fatigue;
        var meta = (archetype.keyStats || []).join(" / ") + " · Fatigue " +
          fatigue.base + " + " + fatigue.perBody + "×BOD (min " + fatigue.minimum + ")";
        grid.appendChild(creationRadioCard(
          "creation-archetype", archetype.slug, creation.archetype === archetype.slug,
          archetype.displayName, meta,
          [archetype.tagline, "Training: " + archetype.training,
            abilityNameSummary(archetype)],
          function (value) {
            creation.archetype = value;
            var picked = RULES ? RULES.getArchetype(value) : null;
            if (picked && !creation.attributesTouched) {
              creation.attributes = RULES
                ? RULES.suggestedAttributes(value)
                : suggestedAttributeValues(picked);
            }
            if (picked && picked.combatTraining.mode === "fixed") {
              creation.combatTraining = picked.combatTraining.skills.slice();
            } else {
              creation.combatTraining = [];
            }
            pruneAbilityChoices();
            saveCreationDraft();
            refreshDetails();
            refreshCreationProgress();
            renderCreationDossier();
          }
        ));
      });
      fieldset.appendChild(grid);
      container.appendChild(fieldset);
      container.appendChild(details);
      refreshDetails();
      container.appendChild(el("a", "button button--ghost", "Read Archetypes of the Blackout",
        chapterHref("archetypes-of-the-blackout")));
    }

    function renderCreationTrainingStep(container) {
      var breakdown = RULES ? RULES.trainingBreakdown(creation) : { components: [], total: 0 };
      var budget = breakdown.total;
      container.appendChild(make("p", "creation-step__hint",
        "Spend the training ranks granted by your Reason, Archetype, and Origin. " +
        "Each rank in a non-combat skill lets you choose one of that skill's abilities. " +
        "Combat training avoids Difficulty with a weapon family."));

      var meters = make("div", "creation-meters");
      breakdown.components.forEach(function (component) {
        meters.appendChild(make("span", "creation-meter",
          component.label + " · " + component.ranks + " ranks"));
      });
      meters.appendChild(make("span", "creation-meter creation-meter--total",
        "Total " + budget + " ranks"));
      container.appendChild(meters);

      var origin = creationOriginEntry();
      if (origin && origin.training.skill) {
        container.appendChild(make("p", "creation-note",
          "Origin rank locked: " + origin.training.skill +
          ". This rank cannot be removed."));
      }
      renderCombatTrainingSection(container);

      var usedLine = make("p", "creation-note");
      var skillList = make("div", "skill-list creation-skill-list");
      var controls = [];
      SKILL_NAMES.forEach(function (skill) {
        var row = make("div", "skill-row");
        row.appendChild(make("span", "skill-row__name", skill));
        var minus = make("button", "button button--tiny skill-step", "−");
        minus.type = "button";
        var rank = make("strong", "skill-rank", String(creation.skills[skill] || 0));
        var plus = make("button", "button button--tiny skill-step", "+");
        plus.type = "button";
        row.appendChild(minus);
        row.appendChild(rank);
        row.appendChild(plus);
        skillList.appendChild(row);
        controls.push({ minus: minus, plus: plus, rank: rank, skill: skill });
      });

      var skillAbilityHost = make("div", "creation-skill-ability-host");
      function refreshSkillChoices() {
        skillAbilityHost.replaceChildren();
        renderSkillAbilityChoices(skillAbilityHost);
      }

      function refreshTraining() {
        var currentUsed = creationSkillUsed();
        var currentBudget = creationSkillBudget();
        usedLine.textContent = "Ranks used " + currentUsed + " / " + currentBudget + ".";
        usedLine.dataset.kind = currentUsed > currentBudget ? "error" : "";
        controls.forEach(function (control) {
          var rank = creation.skills[control.skill] || 0;
          var minimum = creationAutoSkillMinimum(control.skill);
          if (rank < minimum) {
            rank = minimum;
            creation.skills[control.skill] = minimum;
          }
          control.rank.textContent = String(rank);
          control.minus.disabled = rank <= minimum;
          control.minus.title = minimum
            ? "Granted by origin; this rank cannot be removed."
            : "";
          control.plus.disabled = rank >= 2 || currentUsed >= currentBudget;
        });
      }

      function finishCreationSkillChange() {
        syncCreationSkillAbilities();
        saveCreationDraft();
        refreshTraining();
        refreshSkillChoices();
        refreshCreationProgress();
        renderCreationDossier();
        setCreationStatus("");
      }

      controls.forEach(function (control) {
        control.plus.addEventListener("click", function () {
          if (creationSkillUsed() >= creationSkillBudget()) {
            setCreationStatus("You have spent all " + creationSkillBudget() +
              " training ranks. Lower a skill before raising another.", "error");
            return;
          }
          var current = creation.skills[control.skill] || 0;
          if (current >= 2) return;
          if (current === 0) {
            chooseSkillAbility(control.skill, function (abilityId) {
              if (!abilityId) return;
              creation.skills[control.skill] = 1;
              creation.skillAbilities[control.skill] = [abilityId];
              finishCreationSkillChange();
            });
            return;
          }
          var chosen = (creation.skillAbilities[control.skill] || []).slice();
          if (!chosen.length) {
            chooseSkillAbility(control.skill, function (abilityId) {
              if (!abilityId) return;
              var other = otherSkillAbilityId(control.skill, [abilityId]);
              creation.skills[control.skill] = 2;
              creation.skillAbilities[control.skill] = [abilityId];
              if (other) creation.skillAbilities[control.skill].push(other);
              finishCreationSkillChange();
            });
            return;
          }
          var other = otherSkillAbilityId(control.skill, chosen);
          if (other) chosen.push(other);
          creation.skills[control.skill] = 2;
          creation.skillAbilities[control.skill] = chosen.slice(0, 2);
          finishCreationSkillChange();
        });
        control.minus.addEventListener("click", function () {
          if ((creation.skills[control.skill] || 0) <=
              creationAutoSkillMinimum(control.skill)) return;
          creation.skills[control.skill] = (creation.skills[control.skill] || 0) - 1;
          finishCreationSkillChange();
        });
      });

      container.appendChild(usedLine);
      container.appendChild(skillList);
      container.appendChild(skillAbilityHost);
      refreshTraining();
      refreshSkillChoices();

      var resetTraining = make("button", "button button--ghost button--tiny", "Reset ranks");
      resetTraining.type = "button";
      resetTraining.addEventListener("click", function () {
        seedCreationTraining();
        saveCreationDraft();
        goToStep(5, true);
      });
      container.appendChild(resetTraining);
    }

    function renderCreationAttributesStep(container) {
      var archetype = creationArchetypeEntry();
      container.appendChild(make("p", "creation-step__hint",
        "Assign the array 1, 1, 1, 2, 2, 3 to your six attributes. " +
        "You may move points around, but no base attribute can start above 4. " +
        "Your Reason bonus is added on top."));
      if (archetype && archetype.suggestedArray) {
        container.appendChild(make("p", "creation-note",
          "Quick-start array for " + archetype.displayName + ": " +
          archetype.suggestedArray + "."));
      }
      var actions = make("div", "creation-inline-actions");
      var useSuggested = make("button", "button button--tiny", "Use suggested array");
      useSuggested.type = "button";
      var resetArray = make("button", "button button--tiny button--ghost", "Reset to 1, 1, 1, 2, 2, 3");
      resetArray.type = "button";
      actions.appendChild(useSuggested);
      actions.appendChild(resetArray);
      container.appendChild(actions);

      var grid = make("div", "creation-attributes");
      var inputs = {};
      var bonusLabels = {};
      ATTR_KEYS.forEach(function (key) {
        var field = make("label", "creation-attribute");
        field.appendChild(make("span", "creation-attribute__key", key));
        var input = make("input", "input creation-attribute__input");
        input.type = "number";
        input.min = "0";
        input.max = "4";
        input.step = "1";
        input.value = String(Number(creation.attributes[key]) || 0);
        input.setAttribute("aria-label", key + " attribute");
        input.addEventListener("input", function () {
          creation.attributes[key] = Number(input.value) || 0;
          creation.attributesTouched = true;
          saveCreationDraft();
          updateAttributeSummary();
          refreshCreationProgress();
        });
        field.appendChild(input);
        var bonus = make("span", "creation-attribute__bonus");
        field.appendChild(bonus);
        grid.appendChild(field);
        inputs[key] = input;
        bonusLabels[key] = bonus;
      });
      container.appendChild(grid);

      var totalLine = make("p", "creation-note creation-points");
      container.appendChild(totalLine);
      var finalLine = make("p", "creation-note");
      container.appendChild(finalLine);

      function updateAttributeSummary() {
        var total = 0;
        var parents = [];
        ATTR_KEYS.forEach(function (key) {
          var value = Number(creation.attributes[key]);
          if (isFinite(value)) total += value;
        });
        var reason = creationReasonOption();
        ATTR_KEYS.forEach(function (key) {
          var bonus = reason && reason.attr === key ? "+1 Reason" : "";
          bonusLabels[key].textContent = bonus;
          bonusLabels[key].hidden = !bonus;
          if (reason && reason.attr === key) {
            parents.push(key + " " + (Number(creation.attributes[key]) || 0) + " +1 = " +
              creationFinalAttributes()[key]);
          }
        });
        totalLine.textContent = "Base points: " + total + " / 10.";
        totalLine.dataset.kind = total === 10 ? "ok" : "error";
        finalLine.textContent = reason
          ? "Reason bonus: " + reason.name + " · " + parents.join(" ")
          : "Choose a Reason in the previous steps to add a +1 attribute bonus.";
      }

      function setAttributes(values, touched) {
        ATTR_KEYS.forEach(function (key) {
          var value = Number(values[key]);
          creation.attributes[key] = isFinite(value) ? value : 0;
          inputs[key].value = String(creation.attributes[key]);
        });
        creation.attributesTouched = !!touched;
        saveCreationDraft();
        updateAttributeSummary();
        refreshCreationProgress();
      }

      useSuggested.addEventListener("click", function () {
        if (!archetype) {
          setCreationStatus("Choose an archetype first.", "error");
          return;
        }
        setAttributes(suggestedAttributeValues(archetype), false);
        setCreationStatus("Applied the " + displayTitle(archetype.name) + " quick-start array.", "ok");
      });
      resetArray.addEventListener("click", function () {
        var defaults = {};
        var array = [1, 1, 1, 2, 2, 3];
        ATTR_KEYS.forEach(function (key, index) { defaults[key] = array[index]; });
        setAttributes(defaults, true);
        setCreationStatus("Reset to the standard 1, 1, 1, 2, 2, 3 array.", "ok");
      });
      updateAttributeSummary();
    }

    function renderCreationLoadoutStep(container) {
      container.appendChild(make("p", "creation-step__hint",
        "Choose body armor and a weapon loadout. All cartographers start with Light armor; " +
        "Medium needs BOD 1, and only a Hired Gun may start with Heavy armor at BOD 2."));

      var armorField = make("label", "field");
      armorField.appendChild(make("span", "field__label", "Body armor"));
      var armorSelectEl = make("select", "input");
      creationArmorOptions().forEach(function (entry) {
        var option = make("option", "", entry[1]);
        option.value = entry[0];
        armorSelectEl.appendChild(option);
      });
      armorSelectEl.value = normalizedArmor();
      creation.armor = armorSelectEl.value;
      armorSelectEl.addEventListener("change", function () {
        creation.armor = armorSelectEl.value;
        if (RULES) {
          var selectedArmor = RULES.armorOptions(creationSelection()).find(function (option) {
            return String(option.value) === String(creation.armor);
          });
          creation.armorBonus = selectedArmor ? selectedArmor.bonusArmor || 0 : 0;
        }
        saveCreationDraft();
        refreshCreationProgress();
        renderCreationDossier();
      });
      armorField.appendChild(armorSelectEl);
      armorField.appendChild(make("span", "field__hint",
        "Armor adds to Defense. Heavy armor also prevents adding AGL to Defense at the table."));
      container.appendChild(armorField);

      var fieldset = creationFieldset("Loadout pattern");
      var patterns = make("div", "creation-options creation-options--inline");
      [
        ["large-small", "1 Large + 1 Small", "3 relevant Mags"],
        ["small", "3 Small weapons", "4 relevant Mags"]
      ].forEach(function (entry) {
        patterns.appendChild(creationRadioCard(
          "creation-loadout", entry[0], creation.loadout === entry[0], entry[1],
          entry[2], [], function (value) {
            creation.loadout = value;
            if (value === "small") {
              creation.weapons = creation.weapons.filter(function (weapon) {
                return weaponSize(weapon) === "small";
              });
            }
            saveCreationDraft();
            goToStep(7, false);
          }
        ));
      });
      fieldset.appendChild(patterns);
      container.appendChild(fieldset);

      var countLine = make("p", "creation-note creation-points");
      container.appendChild(countLine);

      function refreshWeaponCounts() {
        var counts = creationWeaponCounts();
        countLine.textContent = "Chosen: " + counts.large + " Large · " + counts.small +
          " Small. Target: " + creationWeaponLimit() + ".";
        countLine.dataset.kind = creationWeaponsValid() ? "ok" : "error";
      }

      var attributes = creationFinalAttributes();
      if (attributes.BOD < 2) {
        creation.weapons = creation.weapons.filter(function (weapon) {
          return !weaponIsHeavy(weapon);
        });
      }

      var weaponHeading = make("p", "field__label", "Weapons from the rules");
      container.appendChild(weaponHeading);
      var picker = make("div", "creation-weapons");
      catalog.forEach(function (weapon) {
        // Built-in weapons are granted by a mutation, not chosen from the loadout.
        if (weapon.builtIn) return;
        var size = weaponSize(weapon);
        var heavy = weaponIsHeavy(weapon);
        var blockedByPattern = creation.loadout === "small" && size === "large";
        var blockedByBody = heavy && attributes.BOD < 2;
        var disabled = blockedByPattern || blockedByBody;
        var checked = creation.weapons.some(function (chosen) {
          return chosen.name === weapon.name;
        });
        if (disabled && checked) {
          checked = false;
          creation.weapons = creation.weapons.filter(function (chosen) {
            return chosen.name !== weapon.name;
          });
        }
        var option = make("label", "creation-weapon" + (disabled ? " is-disabled" : ""));
        var input = make("input", "creation-weapon__input");
        input.type = "checkbox";
        input.checked = checked;
        input.disabled = disabled;
        input.addEventListener("change", function () {
          creation.weapons = creation.weapons.filter(function (chosen) {
            return chosen.name !== weapon.name;
          });
          if (input.checked) {
            creation.weapons.push({
              name: weapon.name,
              skill: weapon.skill,
              limit: weapon.limit,
              damage: weapon.damage,
              tags: weapon.tags,
              category: weapon.category,
              ammoType: RULES ? RULES.magTypeForWeapon(weapon) : ""
            });
          }
          saveCreationDraft();
          refreshWeaponCounts();
          refreshCreationProgress();
        });
        option.appendChild(input);
        var body = make("span", "creation-weapon__body");
        body.appendChild(make("span", "creation-weapon__name", weapon.name));
        body.appendChild(make("span", "creation-weapon__meta",
          weapon.category + " · " + weapon.damage + (weapon.tags ? " · " + weapon.tags : "")));
        option.appendChild(body);
        option.appendChild(make("span", "creation-weapon__badge",
          size === "small" ? "Small" : "Large"));
        picker.appendChild(option);
      });
      container.appendChild(picker);
      refreshWeaponCounts();

      var clearWeapons = make("button", "button button--ghost button--tiny", "Clear weapons");
      clearWeapons.type = "button";
      clearWeapons.addEventListener("click", function () {
        creation.weapons = [];
        saveCreationDraft();
        goToStep(7, false);
      });
      container.appendChild(clearWeapons);

      var gearLines = [];
      [creationMutationEntry(), creationOriginEntry()].forEach(function (entry) {
        if (!entry) return;
        entry.gear.forEach(function (line) {
          gearLines.push(entry.displayName + ": " + line);
        });
      });
      if (gearLines.length) {
        var gearPanel = make("div", "creation-gear");
        gearPanel.appendChild(make("p", "field__label", "Starting gear from mutation and origin"));
        var gearList = make("ul", "creation-gear__list");
        gearLines.forEach(function (line) {
          gearList.appendChild(make("li", "", line));
        });
        gearPanel.appendChild(gearList);
        container.appendChild(gearPanel);
      }

      var origin = creationOriginEntry();
      if (origin && origin.rules.headgear) {
        var headgearLabel = make("label", "creation-check");
        var headgearInput = make("input");
        headgearInput.type = "checkbox";
        headgearInput.checked = !!creation.headgear;
        headgearInput.addEventListener("change", function () {
          creation.headgear = headgearInput.checked;
          saveCreationDraft();
        });
        headgearLabel.appendChild(headgearInput);
        headgearLabel.appendChild(make("span", "",
          "Start with Headgear (+1 Armor; -1 WIT in social encounters)"));
        container.appendChild(headgearLabel);
      }

      container.appendChild(make("p", "creation-note",
        "Mags are added to your inventory when you create the cartographer. " +
        "Heavy weapons require BOD 2."));
    }

    function renderCreationReviewStep(container) {
      container.appendChild(make("p", "creation-step__hint",
        "Check the choices below. Pressing Create cartographer writes them to the sheet, " +
        "saves it in this browser, and closes the guide."));

      var problem = creationFirstProblem();
      if (problem) {
        container.appendChild(make("p", "creation-notice", problem.message));
        var fix = make("button", "button button--ghost", "Go to " + CREATION_STEPS[problem.step].label);
        fix.type = "button";
        fix.addEventListener("click", function () { goToStep(problem.step, true); });
        container.appendChild(fix);
      }

      var review = make("dl", "creation-review");
      function addRow(label, value) {
        var row = make("div", "creation-review__row");
        row.appendChild(make("dt", "creation-review__term", label));
        row.appendChild(make("dd", "creation-review__value", value));
        review.appendChild(row);
      }
      function addListRow(label, lines) {
        var row = make("div", "creation-review__row");
        row.appendChild(make("dt", "creation-review__term", label));
        var value = make("dd", "creation-review__value");
        if (!lines.length) {
          value.textContent = "None";
        } else {
          var list = make("ul", "creation-review__list");
          lines.forEach(function (line) { list.appendChild(make("li", "", line)); });
          value.appendChild(list);
        }
        row.appendChild(value);
        review.appendChild(row);
      }

      var derived = creationDerived();
      var finalAttrs = derived ? derived.attributes : creationFinalAttributes();
      var reason = creationReasonOption();
      var archetype = creationArchetypeEntry();
      var fatigue = derived ? derived.fatigue : null;
      var defense = derived ? derived.defense : 0;
      var stress = derived ? derived.stressThreshold : 0;
      var armor = derived ? derived.armor : null;
      var skillLines = SKILL_NAMES.filter(function (skill) {
        return (creation.skills[skill] || 0) > 0;
      }).map(function (skill) {
        var chosen = (creation.skillAbilities[skill] || []).map(function (id) {
          var ability = RULES && RULES.getAbility(id);
          return ability ? (ability.displayName || ability.name) : "";
        }).filter(Boolean);
        return skill + " · rank " + creation.skills[skill] +
          (chosen.length ? " · " + chosen.join(", ") : "");
      });
      var weaponLines = creation.weapons.map(function (weapon) {
        return weapon.name + " · " + (weaponSize(weapon) === "small" ? "Small" : "Large") +
          (weapon.damage ? " · " + weapon.damage : "");
      });
      var combat = RULES ? RULES.combatTrainingFor(creation) : null;
      var combatLines = combat
        ? unique((combat.chosen || []).concat(combat.skills || [], combat.granted || []))
        : [];
      var gearLines = [];
      [creationMutationEntry(), creationOriginEntry()].forEach(function (entry) {
        if (!entry) return;
        entry.gear.forEach(function (line) {
          gearLines.push(entry.displayName + ": " + line);
        });
      });

      addRow("Name", creation.name.trim() || "Unnamed cartographer");
      addRow("Mutation", creation.mutation || "—");
      if (!isJunker()) addRow("Origin", creation.origin || "—");
      addRow("Reason", reason ? reason.name + " · +1 " + reason.attr : "—");
      addRow("Archetype", archetype ? archetype.displayName : "—");
      addRow("Attributes", ATTR_KEYS.map(function (key) {
        return key + " " + finalAttrs[key];
      }).join(" · ") + (reason ? " (Reason bonus included)" : ""));
      addRow("Derived", "Fatigue " + (fatigue === null ? "—" : fatigue) +
        " · Defense " + defense + " · Stress threshold " + stress);
      addListRow("Combat training", combatLines);
      addListRow("Skill ranks", skillLines);
      addRow("Loadout", creationWeaponLimit());
      addListRow("Weapons", weaponLines);
      addRow("Body armor", armor
        ? armor.label + (creation.headgear ? " · Headgear" : "")
        : armorLabel(creation.armor) + (creation.headgear ? " · Headgear" : ""));
      addListRow("Starting gear", gearLines);

      container.appendChild(review);
      renderAbilityEntries(container, "Abilities", creationAbilities(),
        "No abilities selected yet.");
    }

    function applyCreation() {
      var problem = creationFirstProblem();
      if (problem) {
        goToStep(problem.step, true);
        setCreationStatus(problem.message, "error");
        return;
      }
      var hasSheet = false;
      try {
        hasSheet = !!window.localStorage.getItem(SHEET_KEY);
      } catch (error) {
        hasSheet = false;
      }
      if (hasSheet && !window.confirm(
        "Create this cartographer? It will replace the sheet saved in this browser. " +
        "Export the old sheet first if you want to keep it."
      )) {
        return;
      }

      form.reset();
      if (renownInput) renownInput.value = "0";
      if (bagBonusInput) bagBonusInput.value = "0";
      autoSkillDeltas = {};
      setRollModifier(0);
      abilityUses = {};
      inventoryItems = [];
      mags = {};
      traitsTaken = [];
      traitSpentThisDowntime = false;
      actionState = { major: 0, minor: 0 };

      var finalAttrs = creationFinalAttributes();
      var combat = RULES ? RULES.combatTrainingFor(creation) : null;
      var armorOption = RULES ? RULES.normalizedArmor(creationSelection(), creation.armor) : null;
      form.elements.name.value = creation.name;
      mutationSelect.value = creation.mutation;
      originSelect.value = isJunker() ? "" : creation.origin;
      archetypeSelect.value = creation.archetype;
      reasonSelect.value = creation.reason;
      applyArchetype(creation.abilityChoices);
      ATTR_KEYS.forEach(function (key) {
        var input = form.elements["attr" + key];
        if (input) input.value = String(finalAttrs[key]);
      });
      applyOrigin();
      applyMutation();
      SKILL_NAMES.forEach(function (skill) {
        setSkillRank(skill, creation.skills[skill] || 0, false);
      });
      setCombatTraining(combat
        ? unique((combat.chosen || []).concat(combat.skills || [], combat.granted || []))
        : []);
      applyWeapons(creation.weapons);
      pruneGearWeapons();
      form.elements.armor.value = armorOption ? armorOption.value : normalizedArmor();
      form.elements.armorBonus.value = String(
        armorOption ? armorOption.bonusArmor || 0 : creation.armorBonus || 0
      );
      if (RULES) {
        abilityRosterState.ids = RULES.abilitiesFor(creationSelection()).map(function (ability) {
          return ability.id;
        });
        abilityRosterState.skillAbilities = {};
        Object.keys(creation.skillAbilities).forEach(function (skill) {
          abilityRosterState.skillAbilities[skill] = creation.skillAbilities[skill].slice();
        });
        abilityRosterState.abilityChoices = {};
        Object.keys(creation.abilityChoices).forEach(function (abilityId) {
          abilityRosterState.abilityChoices[abilityId] = creation.abilityChoices[abilityId];
        });
        renderAbilityRoster();
      }
      applyStartingMags(creation);
      if (creation.headgear &&
          !inventoryItems.some(function (item) { return /^headgear\b/i.test(item.name); })) {
        inventoryItems.push({ name: "Headgear (+1 Armor; -1 WIT in social encounters)", slots: 0 });
      }
      renderGear();
      renderTraits();
      updateFatigue();
      renderDerived();
      updateArchetypeReference();
      saveLocal();

      var createdName = creation.name.trim() || "cartographer";
      creation = creationDefaultState();
      try {
        window.localStorage.removeItem(CREATION_KEY);
      } catch (error) {
        /* Ignore storage failures. */
      }
      enterPlayMode();
      resetHistory();
      creationSummaryMeta.textContent = "Character created · open to build another";
      setStatus("Created " + createdName + " from the step-by-step guide.", "ok");
      form.scrollIntoView({ block: "start" });
      window.setTimeout(function () {
        if (form.elements.name) form.elements.name.focus({ preventScroll: true });
      }, 50);
    }

    function creationStepProblem(index) {
      switch (CREATION_STEPS[index].id) {
        case "mutation":
          return creation.mutation ? "" : "Choose a mutation before continuing.";
        case "origin":
          return isJunker() || creation.origin
            ? ""
            : "Choose an origin before continuing. A Junker skips this step.";
        case "reason":
          return creation.reason ? "" : "Choose a reason before continuing.";
        case "archetype":
          if (!creation.archetype) return "Choose an archetype before continuing.";
          if (RULES) {
            var archetypeChoices = RULES.abilityChoiceProblems(creation);
            if (archetypeChoices.length) return archetypeChoices[0];
          }
          return "";
        case "training":
          if (RULES) {
            var trainingChoices = RULES.trainingProblems(creation);
            if (trainingChoices.length) return trainingChoices[0];
          }
          return creationSkillUsed() <= creationSkillBudget()
            ? ""
            : "You have spent more training ranks than your choices allow.";
        case "attributes":
          return creationAttributesValid()
            ? ""
            : "Assign exactly 10 points, with every attribute between 0 and 4.";
        case "loadout":
          return creationWeaponsValid() ? "" : creationWeaponsMessage();
        case "review": {
          var problem = creationFirstProblem();
          return problem ? problem.message : "";
        }
        default:
          return "";
      }
    }

    function creationHasProgress() {
      return creation.step > 0 ||
        !!creation.name.trim() ||
        !!creation.mutation ||
        !!creation.origin ||
        !!creation.reason ||
        !!creation.archetype ||
        creation.weapons.length > 0;
    }

    creationBack.addEventListener("click", function () {
      if (creation.step > 0) goToStep(creation.step - 1, true);
    });

    creationNext.addEventListener("click", function () {
      if (creation.step === CREATION_STEPS.length - 1) {
        applyCreation();
        return;
      }
      var message = creationStepProblem(creation.step);
      if (message) {
        setCreationStatus(message, "error");
        return;
      }
      goToStep(creation.step + 1, true);
    });

    creationRestart.addEventListener("click", function () {
      if (creationHasProgress() && !window.confirm(
        "Start over? The sheet is not cleared until you press Create cartographer."
      )) {
        return;
      }
      creation = creationDefaultState();
      try {
        window.localStorage.removeItem(CREATION_KEY);
      } catch (error) {
        /* Ignore storage failures. */
      }
      renderCreationStep(true);
    });

    creationPanel.addEventListener("toggle", function () {
      if (creationPanel.open) renderCreationStep(false);
    });

    [identitySection, statsWrap, skillsSection, abilityRosterSection, sideColumn,
      gearSection, notesSection, referenceDetails]
      .forEach(function (section) { form.appendChild(section); });

    var hasCharacter = (!!stored || !!selected) && !creationDraft;
    body.classList.toggle("has-character", hasCharacter);
    body.classList.toggle("is-creating", !hasCharacter);
    chapterEl.appendChild(creationPanel);
    chapterEl.appendChild(form);
    renderGear();
    renderTraits();
    renderDerived();
    renderCreationStep(false);
    creationPanel.open = !hasCharacter;
    creationBackToSheet.hidden = !savedSheetExists();
    setEditing(!hasCharacter);
    updatePlayHeader();
    resetHistory();
    if (hasCharacter) {
      creationSummaryMeta.textContent = "Open to build another cartographer";
    }

    document.title = "Character sheet — Welcome to the Blackout";
  }

  /* ---------- Hex map ---------- */

  var HEX_KEY = "blackout.hexmap.v1";
  var HEX_TERRAIN = [
    { id: "wilds", label: "Wilds", color: "#4a4438", ink: "#efe3c8" },
    { id: "overgrown", label: "Overgrown", color: "#2f4936", ink: "#d9ebd9" },
    { id: "water", label: "Water", color: "#24424b", ink: "#d3e8ef" },
    { id: "hills", label: "Hills", color: "#5a4a35", ink: "#f1e3ca" },
    { id: "ruins", label: "Ruins", color: "#3b3a40", ink: "#e4e0e8" },
    { id: "road", label: "Road", color: "#6b5b43", ink: "#f7ecd6" },
    { id: "safe", label: "Safe zone", color: "#7a5e20", ink: "#ffe8a8" },
    { id: "lair", label: "Lair", color: "#5e2626", ink: "#ffd9d4" }
  ];

  function terrainById(id) {
    return HEX_TERRAIN.find(function (terrain) { return terrain.id === id; }) || HEX_TERRAIN[0];
  }

  function hexPoints(cx, cy, size) {
    var points = [];
    for (var i = 0; i < 6; i += 1) {
      var angle = Math.PI / 180 * (60 * i - 30);
      points.push((cx + size * Math.cos(angle)).toFixed(2) + "," +
        (cy + size * Math.sin(angle)).toFixed(2));
    }
    return points.join(" ");
  }

  function rollArrayTable(table) {
    var spec = String((table.header && table.header[0]) || "d66").toLowerCase();
    var total;
    if (spec.indexOf("d66") !== -1) total = dice(1, 6) * 10 + dice(1, 6);
    else {
      var match = spec.match(/(\d+)d(\d+)/);
      total = match ? dice(Number(match[1]), Number(match[2])) : dice(2, 6);
    }
    var row = (table.rows || []).find(function (candidate) {
      var range = String(candidate[0]).match(/^(\d+)(?:-(\d+))?(\+)?$/);
      if (!range) return false;
      var low = Number(range[1]);
      var high = range[2] ? Number(range[2]) : low;
      return range[3] ? total >= low : total >= low && total <= high;
    });
    return { roll: total, row: row || null };
  }

  function initHexMap() {
    chapterEl.appendChild(pageHeader(
      "Zone mapper · interactive",
      "Hex map of the Planefall",
      "Each hex is roughly three miles and two hours of travel. Paint terrain, mark points of interest, and keep the map in your browser."
    ));

    var body = make("div", "hex-layout");
    var mapPanel = make("div", "hex-panel");
    var aside = make("aside", "hex-aside");

    var toolbar = make("div", "hex-toolbar");
    var palette = make("div", "chips hex-palette");
    HEX_TERRAIN.forEach(function (terrain, index) {
      var button = make("button", "terrain-chip" + (index === 0 ? " is-active" : ""));
      button.type = "button";
      button.dataset.terrain = terrain.id;
      var swatch = make("span", "terrain-chip__swatch");
      swatch.style.background = terrain.color;
      button.appendChild(swatch);
      button.appendChild(make("span", "", terrain.label));
      palette.appendChild(button);
    });
    toolbar.appendChild(palette);

    var modeLabel = make("label", "field field--inline");
    modeLabel.appendChild(make("span", "field__label", "Click action"));
    var modeSelect = make("select", "input");
    var paintOption = make("option", "", "Paint terrain");
    paintOption.value = "paint";
    var labelOption = make("option", "", "Set label");
    labelOption.value = "label";
    var eraseOption = make("option", "", "Erase to wilds");
    eraseOption.value = "erase";
    modeSelect.appendChild(paintOption);
    modeSelect.appendChild(labelOption);
    modeSelect.appendChild(eraseOption);
    modeLabel.appendChild(modeSelect);
    toolbar.appendChild(modeLabel);
    mapPanel.appendChild(toolbar);

    var canvas = make("div", "hex-canvas");
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "hex-svg");
    svg.setAttribute("role", "group");
    svg.setAttribute("aria-label", "Editable hex map");
    canvas.appendChild(svg);
    mapPanel.appendChild(canvas);

    var status = make("p", "save-status");
    status.setAttribute("aria-live", "polite");
    status.textContent = "Drag to paint, double-click to label. Roll a zone when the crew enters unexplored ground.";
    mapPanel.appendChild(status);

    var hover = make("p", "hex-hover");
    hover.setAttribute("aria-live", "polite");
    hover.textContent = "Wilds";
    mapPanel.appendChild(hover);

    var actions = make("div", "sheet-actions");
    var rollButton = make("button", "button", "Roll a zone");
    rollButton.type = "button";
    var undoButton = make("button", "button button--ghost", "Undo");
    undoButton.type = "button";
    var randomButton = make("button", "button button--ghost", "Randomize map");
    randomButton.type = "button";
    var exportButton = make("button", "button button--ghost", "Export map JSON");
    exportButton.type = "button";
    var importLabel = make("label", "button button--ghost", "Import map");
    var importInput = sheetInput("hex-import", "file");
    importInput.accept = "application/json,.json";
    importInput.hidden = true;
    importLabel.appendChild(importInput);
    var clearButton = make("button", "button button--danger", "Clear labels");
    clearButton.type = "button";
    [rollButton, undoButton, randomButton, exportButton, importLabel, clearButton].forEach(function (button) {
      actions.appendChild(button);
    });
    mapPanel.appendChild(actions);
    body.appendChild(mapPanel);


    var COLS = 12;
    var ROWS = 9;
    var SIZE = 30;
    var MARGIN = 6;
    var state = {
      terrain: new Array(COLS * ROWS).fill("wilds"),
      labels: {}
    };
    var history = [];
    var activeTerrain = "wilds";

    function loadState(data) {
      if (!data || !Array.isArray(data.terrain) || data.terrain.length !== COLS * ROWS) return false;
      state.terrain = data.terrain.map(function (id) { return terrainById(id).id; });
      state.labels = data.labels && typeof data.labels === "object" ? data.labels : {};
      return true;
    }

    try {
      loadState(JSON.parse(window.localStorage.getItem(HEX_KEY) || "null"));
    } catch (error) {
      /* keep blank map */
    }

    function saveState(message) {
      try {
        window.localStorage.setItem(HEX_KEY, JSON.stringify(state));
        status.textContent = message || "Map saved in this browser.";
        status.dataset.kind = "ok";
      } catch (error) {
        status.textContent = "Could not save the map: " + error.message;
        status.dataset.kind = "error";
      }
    }

    function snapshot() {
      return { terrain: state.terrain.slice(), labels: Object.assign({}, state.labels) };
    }

    function pushHistory() {
      history.push(snapshot());
      if (history.length > 50) history.shift();
    }

    function updateHover(index) {
      var terrain = terrainById(state.terrain[index]);
      hover.textContent = "Hex " + (index % COLS + 1) + "." + (Math.floor(index / COLS) + 1) +
        " — " + terrain.label + (state.labels[index] ? " · " + state.labels[index] : "");
    }

    function renderMap() {
      svg.replaceChildren();
      svg.setAttribute("viewBox",
        "0 0 " + (Math.sqrt(3) * SIZE * (COLS + 0.5) + MARGIN * 2) +
        " " + (1.5 * SIZE * (ROWS - 1) + SIZE * 2 + MARGIN * 2));
      for (var row = 0; row < ROWS; row += 1) {
        for (var col = 0; col < COLS; col += 1) {
          var index = row * COLS + col;
          var terrain = terrainById(state.terrain[index]);
          var cx = MARGIN + Math.sqrt(3) * SIZE * (col + 0.5 + 0.5 * (row % 2));
          var cy = MARGIN + SIZE + 1.5 * SIZE * row;
          var group = document.createElementNS("http://www.w3.org/2000/svg", "g");
          group.setAttribute("class", "hex-cell");
          group.setAttribute("data-index", String(index));
          group.setAttribute("tabindex", "0");
          group.setAttribute("role", "button");
          group.setAttribute("aria-label",
            "Hex " + (col + 1) + "," + (row + 1) + ": " + terrain.label +
            (state.labels[index] ? ", " + state.labels[index] : ""));

          var polygon = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
          polygon.setAttribute("points", hexPoints(cx, cy, SIZE - 1));
          polygon.setAttribute("fill", terrain.color);
          polygon.setAttribute("stroke", "#14110d");
          polygon.setAttribute("stroke-width", "1.5");
          group.appendChild(polygon);

          var label = state.labels[index] || terrain.label;
          var text = document.createElementNS("http://www.w3.org/2000/svg", "text");
          text.setAttribute("x", cx);
          text.setAttribute("y", cy + 4);
          text.setAttribute("text-anchor", "middle");
          text.setAttribute("fill", terrain.ink);
          text.setAttribute("class", "hex-cell__label");
          text.textContent = label.length > 14 ? label.slice(0, 13) + "…" : label;
          group.appendChild(text);

          var coordinate = document.createElementNS("http://www.w3.org/2000/svg", "text");
          coordinate.setAttribute("x", cx);
          coordinate.setAttribute("y", cy + 15);
          coordinate.setAttribute("text-anchor", "middle");
          coordinate.setAttribute("class", "hex-cell__coord");
          coordinate.textContent = col + 1 + "." + (row + 1);
          group.appendChild(coordinate);

          svg.appendChild(group);
        }
      }
    }

    function paint(index) {
      var mode = modeSelect.value;
      if (mode === "label") {
        var current = state.labels[index] || "";
        var next = window.prompt("Label for this hex (leave blank to clear):", current);
        if (next === null) return;
        pushHistory();
        if (next.trim()) state.labels[index] = next.trim();
        else delete state.labels[index];
      } else if (mode === "erase") {
        if (state.terrain[index] === "wilds" && !state.labels[index]) return;
        pushHistory();
        state.terrain[index] = "wilds";
        delete state.labels[index];
      } else {
        if (state.terrain[index] === activeTerrain) return;
        pushHistory();
        state.terrain[index] = activeTerrain;
      }
      renderMap();
      updateHover(index);
      saveState();
    }

    var painting = false;
    svg.addEventListener("pointerdown", function (event) {
      var cell = event.target.closest(".hex-cell");
      if (!cell) return;
      var index = Number(cell.dataset.index);
      if (modeSelect.value === "label") {
        paint(index);
        return;
      }
      painting = true;
      try { svg.setPointerCapture(event.pointerId); } catch (error) { /* ignore */ }
      paint(index);
    });
    svg.addEventListener("pointermove", function (event) {
      var cell = event.target.closest(".hex-cell");
      if (!cell) return;
      var index = Number(cell.dataset.index);
      updateHover(index);
      if (painting && modeSelect.value !== "label") paint(index);
    });
    svg.addEventListener("pointerup", function () { painting = false; });
    svg.addEventListener("pointercancel", function () { painting = false; });

    svg.addEventListener("keydown", function (event) {
      if (event.key !== "Enter" && event.key !== " ") return;
      var cell = event.target.closest(".hex-cell");
      if (!cell) return;
      event.preventDefault();
      paint(Number(cell.dataset.index));
    });

    palette.addEventListener("click", function (event) {
      var button = event.target.closest(".terrain-chip");
      if (!button) return;
      activeTerrain = button.dataset.terrain;
      palette.querySelectorAll(".terrain-chip").forEach(function (chip) {
        chip.classList.toggle("is-active", chip === button);
      });
      modeSelect.value = "paint";
    });

    undoButton.addEventListener("click", function () {
      if (!history.length) {
        status.textContent = "Nothing to undo.";
        status.dataset.kind = "";
        return;
      }
      var previous = history.pop();
      state.terrain = previous.terrain;
      state.labels = previous.labels;
      renderMap();
      saveState("Undid the last change.");
    });

    randomButton.addEventListener("click", function () {
      pushHistory();
      var ids = HEX_TERRAIN.map(function (terrain) { return terrain.id; });
      state.terrain = state.terrain.map(function () {
        return ids[Math.floor(Math.random() * ids.length)];
      });
      state.labels = {};
      renderMap();
      saveState("Randomized the map.");
    });

    rollButton.addEventListener("click", function () {
      var result = rollArrayTable(BOOK.dm.zoneTable);
      if (!result.row) {
        status.textContent = "Rolled " + result.roll + ", but no zone matched.";
        return;
      }
      status.textContent = "Zone roll " + result.roll + ": " + result.row[1];
      status.dataset.kind = "ok";
    });

    exportButton.addEventListener("click", function () {
      var blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
      var url = URL.createObjectURL(blob);
      var anchor = make("a");
      anchor.href = url;
      anchor.download = "blackout-hex-map.json";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      saveState("Exported blackout-hex-map.json.");
    });

    importInput.addEventListener("change", function () {
      var file = importInput.files && importInput.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.addEventListener("load", function () {
        try {
          if (!loadState(JSON.parse(reader.result))) {
            throw new Error("Expected terrain for all " + COLS * ROWS + " hexes.");
          }
          renderMap();
          saveState("Imported " + file.name + ".");
        } catch (error) {
          status.textContent = "Import failed: " + error.message;
          status.dataset.kind = "error";
        }
      });
      reader.readAsText(file);
      importInput.value = "";
    });

    clearButton.addEventListener("click", function () {
      if (!window.confirm("Clear every label and return all hexes to wilds?")) return;
      pushHistory();
      state.terrain = new Array(COLS * ROWS).fill("wilds");
      state.labels = {};
      renderMap();
      saveState("Cleared the map.");
    });

    var terrainLegend = make("section", "side-panel hex-legend");
    terrainLegend.appendChild(make("h2", "", "Terrain"));
    var terrainList = make("ul", "hex-legend__list");
    HEX_TERRAIN.forEach(function (terrain) {
      var item = make("li");
      var swatch = make("span", "hex-legend__swatch");
      swatch.style.background = terrain.color;
      item.appendChild(swatch);
      item.appendChild(make("span", "", terrain.label));
      terrainList.appendChild(item);
    });
    terrainLegend.appendChild(terrainList);
    aside.appendChild(terrainLegend);

    var legend = make("section", "side-panel");
    legend.appendChild(make("h2", "", "Zone procedure"));
    legend.appendChild(make("p", "", "Roll a zone type when the crew enters unexplored ground. One hex is about three miles and two hours; explored hexes take one hour, roads halve that again."));
    legend.appendChild(el("a", "button button--ghost", "Travel rules",
      chapterHref("travel-and-cycles")));
    aside.appendChild(legend);

    body.appendChild(aside);
    chapterEl.appendChild(body);

    renderMap();
    document.title = "Hex map — Welcome to the Blackout";
  }

  function initHexMapInfinite() {
    chapterEl.appendChild(pageHeader(
      "Zone mapper · infinite",
      "Hex map of the Planefall",
      "An infinite flat-top hex map starting at 0,0. Click a hex to open its notes, paint terrain, place landmarks, pan, and zoom."
    ));

    var HEX_TERRAIN = [
      { id: "wilds", label: "Wilds", color: "#4a4438", ink: "#efe3c8" },
      { id: "overgrown", label: "Overgrown", color: "#2f4936", ink: "#d9ebd9" },
      { id: "forest", label: "Forest", color: "#25412f", ink: "#d4e8d6" },
      { id: "water", label: "Water", color: "#24424b", ink: "#d3e8ef" },
      { id: "hills", label: "Hills", color: "#5a4a35", ink: "#f1e3ca" },
      { id: "mountain", label: "Mountain", color: "#4c4741", ink: "#eee8dc" },
      { id: "swamp", label: "Swamp", color: "#3d4430", ink: "#e4edc9" },
      { id: "ruins", label: "Ruins", color: "#3b3a40", ink: "#e4e0e8" },
      { id: "road", label: "Road", color: "#6b5b43", ink: "#f7ecd6" },
      { id: "safe", label: "Safe zone", color: "#7a5e20", ink: "#ffe8a8" },
      { id: "lair", label: "Lair", color: "#5e2626", ink: "#ffd9d4" }
    ];
    var HEX_FEATURES = [
      { id: "settlement", label: "Settlement", glyph: "⌂", color: "#f0bd67" },
      { id: "river", label: "River / ford", glyph: "≈", color: "#8ed0e0" },
      { id: "ruin", label: "Ruin", glyph: "▣", color: "#c39a70" },
      { id: "lair", label: "Lair", glyph: "▲", color: "#e07a68" },
      { id: "resource", label: "Resource", glyph: "✦", color: "#80cbb3" },
      { id: "hazard", label: "Hazard", glyph: "!", color: "#ef9a84" },
      { id: "landmark", label: "Landmark", glyph: "◆", color: "#a7c9e8" },
      { id: "camp", label: "Camp", glyph: "◉", color: "#e8bd70" },
      { id: "quest", label: "Quest", glyph: "?", color: "#c9a5e8" }
    ];

    function terrainById(id) {
      return HEX_TERRAIN.find(function (terrain) { return terrain.id === id; }) || HEX_TERRAIN[0];
    }
    function featureById(id) {
      return HEX_FEATURES.find(function (feature) { return feature.id === id; }) || null;
    }

    var HEX_SIZE = 30;
    var HEX_SQRT3 = Math.sqrt(3);
    var HEX_VIEW_W = 1000;
    var HEX_VIEW_H = 680;
    var state = {
      version: 2,
      terrain: {},
      labels: {},
      notes: {},
      features: {},
      view: { panX: 0, panY: 0, zoom: 1 }
    };
    var history = [];
    var activeTerrain = "wilds";
    var selectedKey = null;
    var inspectorDirty = false;
    var painting = false;
    var drag = null;

    var layout = make("div", "hex-layout");
    var mapPanel = make("div", "hex-panel");
    var aside = make("aside", "hex-aside");

    var toolbar = make("div", "hex-toolbar");
    var palette = make("div", "chips hex-palette");
    HEX_TERRAIN.forEach(function (terrain, index) {
      var button = make("button", "terrain-chip" + (index === 0 ? " is-active" : ""));
      button.type = "button";
      button.dataset.terrain = terrain.id;
      var swatch = make("span", "terrain-chip__swatch");
      swatch.style.background = terrain.color;
      button.appendChild(swatch);
      button.appendChild(make("span", "", terrain.label));
      palette.appendChild(button);
    });
    toolbar.appendChild(palette);

    var modeLabel = make("label", "field field--inline");
    modeLabel.appendChild(make("span", "field__label", "Map mode"));
    var modeSelect = make("select", "input");
    [["select", "Select / notes"], ["paint", "Paint terrain"], ["pan", "Pan map"]]
      .forEach(function (entry) {
        var option = make("option", "", entry[1]);
        option.value = entry[0];
        modeSelect.appendChild(option);
      });
    modeLabel.appendChild(modeSelect);
    toolbar.appendChild(modeLabel);

    var viewTools = make("div", "hex-view-tools");
    var zoomOutButton = make("button", "button button--tiny button--ghost", "−");
    zoomOutButton.type = "button";
    zoomOutButton.title = "Zoom out";
    zoomOutButton.setAttribute("aria-label", "Zoom out");
    var zoomInButton = make("button", "button button--tiny button--ghost", "+");
    zoomInButton.type = "button";
    zoomInButton.title = "Zoom in";
    zoomInButton.setAttribute("aria-label", "Zoom in");
    var resetViewButton = make("button", "button button--tiny button--ghost", "Reset view");
    resetViewButton.type = "button";
    resetViewButton.title = "Center the map on 0,0";
    viewTools.appendChild(zoomOutButton);
    viewTools.appendChild(zoomInButton);
    viewTools.appendChild(resetViewButton);
    toolbar.appendChild(viewTools);
    mapPanel.appendChild(toolbar);

    var canvas = make("div", "hex-canvas");
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "hex-svg");
    svg.setAttribute("viewBox", "0 0 " + HEX_VIEW_W + " " + HEX_VIEW_H);
    svg.setAttribute("role", "application");
    svg.setAttribute("aria-label", "Infinite editable hex map. Click a hex to inspect it; choose Paint terrain or Pan map from the toolbar.");
    canvas.appendChild(svg);
    mapPanel.appendChild(canvas);

    var status = make("p", "save-status");
    status.setAttribute("aria-live", "polite");
    status.textContent = "Click a hex to open notes. Drag to pan, scroll to zoom, or choose Paint terrain to color.";
    mapPanel.appendChild(status);

    var hover = make("p", "hex-hover");
    hover.setAttribute("aria-live", "polite");
    hover.textContent = "Origin 0,0";
    mapPanel.appendChild(hover);
    var actions = make("div", "sheet-actions");
    var rollButton = make("button", "button", "Roll a zone");
    rollButton.type = "button";
    var undoButton = make("button", "button button--ghost", "Undo");
    undoButton.type = "button";
    var randomButton = make("button", "button button--ghost", "Randomize visible");
    randomButton.type = "button";
    var exportButton = make("button", "button button--ghost", "Export map JSON");
    exportButton.type = "button";
    var importLabel = make("label", "button button--ghost", "Import map");
    var importInput = sheetInput("hex-import", "file");
    importInput.accept = "application/json,.json";
    importInput.hidden = true;
    importLabel.appendChild(importInput);
    var clearButton = make("button", "button button--danger", "Clear map");
    clearButton.type = "button";
    [rollButton, undoButton, randomButton, exportButton, importLabel, clearButton]
      .forEach(function (button) { actions.appendChild(button); });
    mapPanel.appendChild(actions);
    layout.appendChild(mapPanel);

    var inspector = make("section", "side-panel hex-inspector");
    inspector.hidden = true;
    var inspectorHead = make("div", "hex-inspector__head");
    var inspectorTitle = make("h2", "", "Hex notes");
    var inspectorClose = make("button", "hex-inspector__close", "×");
    inspectorClose.type = "button";
    inspectorClose.setAttribute("aria-label", "Close hex notes");
    inspectorHead.appendChild(inspectorTitle);
    inspectorHead.appendChild(inspectorClose);
    inspector.appendChild(inspectorHead);
    var inspectorCoord = make("p", "hex-inspector__coord", "—");
    inspector.appendChild(inspectorCoord);

    function inspectorField(labelText, control) {
      var field = make("label", "field");
      field.appendChild(make("span", "field__label", labelText));
      field.appendChild(control);
      return field;
    }

    var inspectorTerrain = make("select", "input");
    HEX_TERRAIN.forEach(function (terrain) {
      var option = make("option", "", terrain.label);
      option.value = terrain.id;
      inspectorTerrain.appendChild(option);
    });
    inspector.appendChild(inspectorField("Terrain", inspectorTerrain));
    var inspectorLabel = sheetInput("hex-label", "text", "Name this hex", "");
    inspectorLabel.className = "input";
    inspector.appendChild(inspectorField("Label", inspectorLabel));
    var inspectorNotes = sheetTextarea("hex-notes", 4, "Landmarks, encounters, resources, warnings…");
    inspectorNotes.className = "input";
    inspector.appendChild(inspectorField("Notes", inspectorNotes));

    var featureRow = make("div", "hex-feature-row");
    var inspectorFeature = make("select", "input");
    inspectorFeature.setAttribute("aria-label", "Feature type");
    HEX_FEATURES.forEach(function (feature) {
      var option = make("option", "", feature.glyph + " " + feature.label);
      option.value = feature.id;
      inspectorFeature.appendChild(option);
    });
    var featureAdd = make("button", "button button--tiny", "Add feature");
    featureAdd.type = "button";
    featureRow.appendChild(inspectorFeature);
    featureRow.appendChild(featureAdd);
    inspector.appendChild(featureRow);
    var inspectorFeatureList = make("div", "hex-inspector__features");
    inspector.appendChild(inspectorFeatureList);

    aside.appendChild(inspector);
    layout.appendChild(aside);
    function keyFor(q, r) {
      return q + "," + r;
    }

    function parseKey(key) {
      var match = String(key).match(/^(-?\d+),(-?\d+)$/);
      return match ? { q: Number(match[1]), r: Number(match[2]) } : null;
    }

    function copyMap(source) {
      var target = {};
      Object.keys(source || {}).forEach(function (key) { target[key] = source[key]; });
      return target;
    }

    function cloneFeatures(source) {
      var target = {};
      Object.keys(source || {}).forEach(function (key) {
        target[key] = source[key].slice();
      });
      return target;
    }

    function validZoom(value) {
      var zoom = Number(value);
      return isFinite(zoom) ? Math.max(0.55, Math.min(2.5, zoom)) : 1;
    }

    function normalizeData(data) {
      if (!data || typeof data !== "object") return null;
      var next = {
        version: 2,
        terrain: {},
        labels: {},
        notes: {},
        features: {},
        view: { panX: 0, panY: 0, zoom: 1 }
      };

      if (Array.isArray(data.terrain)) {
        var cols = 12;
        var rows = 9;
        data.terrain.forEach(function (id, index) {
          var q = (index % cols) - 6;
          var r = Math.floor(index / cols) - 5;
          var terrain = terrainById(id);
          if (terrain.id !== "wilds") next.terrain[keyFor(q, r)] = terrain.id;
        });
        Object.keys(data.labels || {}).forEach(function (oldIndex) {
          var index = Number(oldIndex);
          if (!isFinite(index) || index < 0 || index >= cols * rows) return;
          var q = (index % cols) - 6;
          var r = Math.floor(index / cols) - 5;
          if (String(data.labels[oldIndex]).trim()) {
            next.labels[keyFor(q, r)] = String(data.labels[oldIndex]).trim();
          }
        });
      } else if (data.terrain && typeof data.terrain === "object") {
        Object.keys(data.terrain).forEach(function (key) {
          if (!parseKey(key)) return;
          var terrain = terrainById(data.terrain[key]);
          if (terrain.id !== "wilds") next.terrain[key] = terrain.id;
        });
        Object.keys(data.labels || {}).forEach(function (key) {
          if (parseKey(key) && String(data.labels[key]).trim()) {
            next.labels[key] = String(data.labels[key]).trim();
          }
        });
        Object.keys(data.notes || {}).forEach(function (key) {
          if (parseKey(key) && String(data.notes[key]).trim()) {
            next.notes[key] = String(data.notes[key]).trim();
          }
        });
        Object.keys(data.features || {}).forEach(function (key) {
          if (!parseKey(key) || !Array.isArray(data.features[key])) return;
          var ids = data.features[key].filter(function (id) {
            return !!featureById(id);
          });
          if (ids.length) next.features[key] = ids;
        });
      } else {
        return null;
      }

      if (data.view && typeof data.view === "object") {
        next.view = {
          panX: isFinite(Number(data.view.panX)) ? Number(data.view.panX) : 0,
          panY: isFinite(Number(data.view.panY)) ? Number(data.view.panY) : 0,
          zoom: validZoom(data.view.zoom)
        };
      }
      return next;
    }

    function loadState(data) {
      var next = normalizeData(data);
      if (!next) return false;
      state = next;
      return true;
    }

    function saveState(message) {
      window.clearTimeout(saveTimer);
      state.view = {
        panX: state.view.panX,
        panY: state.view.panY,
        zoom: state.view.zoom
      };
      try {
        window.localStorage.setItem(HEX_KEY, JSON.stringify(state));
        if (message) {
          status.textContent = message;
          status.dataset.kind = "ok";
        }
      } catch (error) {
        status.textContent = "Could not save the map: " + error.message;
        status.dataset.kind = "error";
      }
    }

    function scheduleSave() {
      window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(function () { saveState(); }, 280);
    }

    function snapshot() {
      return {
        terrain: copyMap(state.terrain),
        labels: copyMap(state.labels),
        notes: copyMap(state.notes),
        features: cloneFeatures(state.features)
      };
    }

    function pushHistory() {
      history.push(snapshot());
      if (history.length > 80) history.shift();
    }

    function applySnapshot(previous) {
      state.terrain = previous.terrain;
      state.labels = previous.labels;
      state.notes = previous.notes;
      state.features = previous.features;
    }

    var loaded = null;
    try {
      loaded = JSON.parse(window.localStorage.getItem(HEX_KEY) || "null");
    } catch (error) {
      loaded = null;
    }
    if (loaded) loadState(loaded);
    function hexCenterWorld(q, r) {
      return {
        x: 1.5 * HEX_SIZE * q,
        y: HEX_SQRT3 * HEX_SIZE * (r + q / 2)
      };
    }

    function hexScreenPoint(q, r) {
      var world = hexCenterWorld(q, r);
      return {
        x: HEX_VIEW_W / 2 + world.x * state.view.zoom + state.view.panX,
        y: HEX_VIEW_H / 2 + world.y * state.view.zoom + state.view.panY
      };
    }

    function hexPointsAt(cx, cy, size) {
      var points = [];
      for (var i = 0; i < 6; i += 1) {
        var angle = Math.PI / 3 * i;
        points.push((cx + size * Math.cos(angle)).toFixed(2) + "," +
          (cy + size * Math.sin(angle)).toFixed(2));
      }
      return points.join(" ");
    }

    function screenToSvg(event) {
      var point = svg.createSVGPoint();
      point.x = event.clientX;
      point.y = event.clientY;
      var matrix = svg.getScreenCTM();
      if (!matrix) return { x: 0, y: 0 };
      return point.matrixTransform(matrix.inverse());
    }

    function visibleRange() {
      var zoom = state.view.zoom;
      var xMin = (-HEX_VIEW_W / 2 - state.view.panX) / zoom;
      var xMax = (HEX_VIEW_W / 2 - state.view.panX) / zoom;
      var yMin = (-HEX_VIEW_H / 2 - state.view.panY) / zoom;
      var yMax = (HEX_VIEW_H / 2 - state.view.panY) / zoom;
      var qMin = Math.floor(xMin / (1.5 * HEX_SIZE)) - 2;
      var qMax = Math.ceil(xMax / (1.5 * HEX_SIZE)) + 2;
      var rMin = Math.floor(yMin / (HEX_SQRT3 * HEX_SIZE) - qMax / 2) - 2;
      var rMax = Math.ceil(yMax / (HEX_SQRT3 * HEX_SIZE) - qMin / 2) + 2;
      return { qMin: qMin, qMax: qMax, rMin: rMin, rMax: rMax };
    }

    var saveTimer = null;
    var renderTimer = null;

    function updateHover(key) {
      if (!key) {
        hover.textContent = "Origin 0,0";
        return;
      }
      var pos = parseKey(key);
      var terrain = terrainById(state.terrain[key]);
      var featureNames = (state.features[key] || []).map(function (id) {
        var feature = featureById(id);
        return feature ? feature.label : "";
      }).filter(Boolean);
      hover.textContent = "Hex " + pos.q + "," + pos.r + " — " + terrain.label +
        (state.labels[key] ? " · " + state.labels[key] : "") +
        (featureNames.length ? " · " + featureNames.join(", ") : "") +
        (state.notes[key] ? " · notes" : "");
    }

    function scheduleRender() {
      window.clearTimeout(renderTimer);
      renderTimer = window.setTimeout(function () { renderMap(); }, 45);
    }
    function renderMap() {
      window.clearTimeout(renderTimer);
      var viewRect = svg.getBoundingClientRect();
      if (viewRect.width > 0 && viewRect.height > 0) {
        HEX_VIEW_W = Math.max(320, Math.round(viewRect.width));
        HEX_VIEW_H = Math.max(240, Math.round(viewRect.height));
      }
      svg.setAttribute("viewBox", "0 0 " + HEX_VIEW_W + " " + HEX_VIEW_H);
      svg.replaceChildren();
      var range = visibleRange();
      var radius = HEX_SIZE * state.view.zoom;
      for (var q = range.qMin; q <= range.qMax; q += 1) {
        for (var r = range.rMin; r <= range.rMax; r += 1) {
          var center = hexScreenPoint(q, r);
          if (center.x < -radius * 1.5 || center.x > HEX_VIEW_W + radius * 1.5 ||
              center.y < -radius * 1.5 || center.y > HEX_VIEW_H + radius * 1.5) continue;
          var key = keyFor(q, r);
          var terrain = terrainById(state.terrain[key]);
          var group = document.createElementNS("http://www.w3.org/2000/svg", "g");
          group.setAttribute("class", "hex-cell" + (key === selectedKey ? " is-selected" : ""));
          group.setAttribute("data-key", key);
          group.setAttribute("tabindex", "0");
          group.setAttribute("role", "button");
          var featureNames = (state.features[key] || []).map(function (id) {
            var feature = featureById(id);
            return feature ? feature.label : "";
          }).filter(Boolean);
          group.setAttribute("aria-label",
            "Hex " + q + "," + r + ": " + terrain.label +
            (state.labels[key] ? ", " + state.labels[key] : "") +
            (featureNames.length ? ", " + featureNames.join(", ") : "") +
            (state.notes[key] ? ", has notes" : ""));

          var polygon = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
          polygon.setAttribute("points", hexPointsAt(center.x, center.y, radius - 1));
          polygon.setAttribute("fill", terrain.color);
          polygon.setAttribute("stroke", "#14110d");
          polygon.setAttribute("stroke-width", "1.5");
          group.appendChild(polygon);

          if (q === 0 && r === 0) {
            var origin = document.createElementNS("http://www.w3.org/2000/svg", "circle");
            origin.setAttribute("cx", center.x);
            origin.setAttribute("cy", center.y);
            origin.setAttribute("r", String(Math.max(10, radius * 0.52)));
            origin.setAttribute("class", "hex-cell__origin");
            group.appendChild(origin);
          }

          var display = state.labels[key] || (terrain.id === "wilds" ? "" : terrain.label);
          if (display) {
            var label = document.createElementNS("http://www.w3.org/2000/svg", "text");
            label.setAttribute("x", center.x);
            label.setAttribute("y", center.y + 4);
            label.setAttribute("text-anchor", "middle");
            label.setAttribute("fill", terrain.ink);
            label.setAttribute("class", "hex-cell__label");
            label.textContent = display.length > 14 ? display.slice(0, 13) + "…" : display;
            group.appendChild(label);
          }

          var coord = document.createElementNS("http://www.w3.org/2000/svg", "text");
          coord.setAttribute("x", center.x);
          coord.setAttribute("y", center.y + 15);
          coord.setAttribute("text-anchor", "middle");
          coord.setAttribute("class", "hex-cell__coord");
          coord.textContent = q + "," + r;
          group.appendChild(coord);
          (state.features[key] || []).forEach(function (id, index) {
            var feature = featureById(id);
            if (!feature) return;
            var marker = document.createElementNS("http://www.w3.org/2000/svg", "text");
            marker.setAttribute("x", center.x + radius * 0.52);
            marker.setAttribute("y", center.y - radius * 0.35 + index * 8);
            marker.setAttribute("text-anchor", "middle");
            marker.setAttribute("fill", feature.color);
            marker.setAttribute("class", "hex-cell__feature");
            marker.textContent = feature.glyph;
            var title = document.createElementNS("http://www.w3.org/2000/svg", "title");
            title.textContent = feature.label;
            marker.appendChild(title);
            group.appendChild(marker);
          });

          if (state.notes[key]) {
            var noteMarker = document.createElementNS("http://www.w3.org/2000/svg", "text");
            noteMarker.setAttribute("x", center.x - radius * 0.52);
            noteMarker.setAttribute("y", center.y + radius * 0.5);
            noteMarker.setAttribute("text-anchor", "middle");
            noteMarker.setAttribute("class", "hex-cell__note");
            noteMarker.textContent = "✎";
            group.appendChild(noteMarker);
          }
          svg.appendChild(group);
        }
      }
    }
    function updateInspectorSummary() {
      if (!selectedKey) return;
      var terrain = terrainById(state.terrain[selectedKey]);
      inspectorCoord.textContent = "Terrain: " + terrain.label +
        (state.notes[selectedKey] ? " · Notes saved" : " · No notes yet");
    }

    function updateInspector() {
      if (!selectedKey) {
        inspector.hidden = true;
        return;
      }
      inspector.hidden = false;
      var pos = parseKey(selectedKey);
      var terrain = terrainById(state.terrain[selectedKey]);
      inspectorTitle.textContent = "Hex " + pos.q + "," + pos.r;
      updateInspectorSummary();
      inspectorTerrain.value = terrain.id;
      inspectorLabel.value = state.labels[selectedKey] || "";
      inspectorNotes.value = state.notes[selectedKey] || "";
      renderInspectorFeatures();
      inspectorDirty = false;
    }

    function renderInspectorFeatures() {
      inspectorFeatureList.replaceChildren();
      var ids = selectedKey ? (state.features[selectedKey] || []) : [];
      if (!ids.length) {
        inspectorFeatureList.appendChild(make("span", "hex-inspector__empty", "No landmarks added."));
        return;
      }
      ids.forEach(function (id) {
        var feature = featureById(id);
        if (!feature) return;
        var chip = make("span", "hex-feature-chip");
        chip.appendChild(make("span", "hex-feature-chip__glyph", feature.glyph));
        chip.appendChild(make("span", "", feature.label));
        var remove = make("button", "hex-feature-chip__remove", "×");
        remove.type = "button";
        remove.setAttribute("aria-label", "Remove " + feature.label);
        remove.addEventListener("click", function () {
          pushHistory();
          state.features[selectedKey] = (state.features[selectedKey] || []).filter(function (value) {
            return value !== id;
          });
          if (!state.features[selectedKey].length) delete state.features[selectedKey];
          renderInspectorFeatures();
          renderMap();
          updateHover(selectedKey);
          saveState("Removed " + feature.label + ".");
        });
        chip.appendChild(remove);
        inspectorFeatureList.appendChild(chip);
      });
    }

    function selectHex(key) {
      selectedKey = key;
      updateInspector();
      updateHover(key);
      renderMap();
      if (!inspector.hidden && window.matchMedia("(max-width: 900px)").matches) {
        // On phones the inspector sits below the map, so bring it into view.
        inspector.scrollIntoView({
          block: "nearest",
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"
        });
      }
    }

    function markInspectorDirty(message) {
      if (!inspectorDirty) {
        pushHistory();
        inspectorDirty = true;
      }
      scheduleRender();
      scheduleSave();
      if (message) status.textContent = message;
    }

    function paintKey(key) {
      if (!key) return;
      if (activeTerrain === "wilds") {
        if (state.terrain[key]) delete state.terrain[key];
      } else {
        state.terrain[key] = activeTerrain;
      }
      if (key === selectedKey) updateInspector();
    }

    function zoomAt(factor, point) {
      var oldZoom = state.view.zoom;
      var nextZoom = validZoom(oldZoom * factor);
      if (nextZoom === oldZoom) return;
      var anchor = point || { x: HEX_VIEW_W / 2, y: HEX_VIEW_H / 2 };
      var worldX = (anchor.x - HEX_VIEW_W / 2 - state.view.panX) / oldZoom;
      var worldY = (anchor.y - HEX_VIEW_H / 2 - state.view.panY) / oldZoom;
      state.view.zoom = nextZoom;
      state.view.panX = anchor.x - HEX_VIEW_W / 2 - worldX * nextZoom;
      state.view.panY = anchor.y - HEX_VIEW_H / 2 - worldY * nextZoom;
      renderMap();
      scheduleSave();
    }

    function resetView() {
      state.view.panX = 0;
      state.view.panY = 0;
      state.view.zoom = 1;
      renderMap();
      saveState("Centered the map on 0,0.");
    }
    function keyFromEvent(event) {
      var cell = event.target.closest ? event.target.closest(".hex-cell") : null;
      return cell ? cell.dataset.key : null;
    }

    function startDrag(event, key) {
      drag = {
        start: screenToSvg(event),
        last: screenToSvg(event),
        key: key,
        moved: false,
        panning: false
      };
      try { svg.setPointerCapture(event.pointerId); } catch (error) { /* ignore */ }
    }

    svg.addEventListener("pointerdown", function (event) {
      if (event.button === 2) return;
      var key = keyFromEvent(event);
      var mode = modeSelect.value;
      if (mode === "paint" && key) {
        pushHistory();
        painting = true;
        paintKey(key);
        renderMap();
        updateHover(key);
        try { svg.setPointerCapture(event.pointerId); } catch (error) { /* ignore */ }
        return;
      }
      startDrag(event, key);
    });

    svg.addEventListener("pointermove", function (event) {
      var key = keyFromEvent(event);
      if (key) updateHover(key);
      if (painting) {
        if (key && modeSelect.value === "paint") {
          paintKey(key);
          scheduleRender();
        }
        event.preventDefault();
        return;
      }
      if (!drag) return;
      var point = screenToSvg(event);
      var dx = point.x - drag.last.x;
      var dy = point.y - drag.last.y;
      if (!drag.moved && Math.abs(point.x - drag.start.x) + Math.abs(point.y - drag.start.y) > 3) {
        drag.moved = true;
        drag.panning = true;
        svg.classList.add("is-panning");
      }
      if (drag.panning) {
        state.view.panX += dx;
        state.view.panY += dy;
        renderMap();
        event.preventDefault();
      }
      drag.last = point;
    });

    function endPointer(event) {
      if (painting) {
        painting = false;
        saveState("Map saved.");
        return;
      }
      if (drag) {
        if (!drag.moved && drag.key && modeSelect.value === "select") {
          selectHex(drag.key);
        } else if (drag.panning) {
          scheduleSave();
        }
        drag = null;
      }
      svg.classList.remove("is-panning");
    }
    svg.addEventListener("pointerup", endPointer);
    svg.addEventListener("pointercancel", function () {
      painting = false;
      drag = null;
      svg.classList.remove("is-panning");
    });
    svg.addEventListener("pointerleave", function () {
      if (!drag && !painting) updateHover(null);
    });

    svg.addEventListener("keydown", function (event) {
      if (event.key !== "Enter" && event.key !== " ") return;
      var key = keyFromEvent(event);
      if (!key) return;
      event.preventDefault();
      if (modeSelect.value === "paint") {
        pushHistory();
        paintKey(key);
        renderMap();
        saveState("Painted hex.");
      } else {
        selectHex(key);
      }
    });

    svg.addEventListener("wheel", function (event) {
      event.preventDefault();
      zoomAt(event.deltaY < 0 ? 1.12 : 0.89, screenToSvg(event));
    }, { passive: false });

    zoomOutButton.addEventListener("click", function () { zoomAt(0.82); });
    zoomInButton.addEventListener("click", function () { zoomAt(1.22); });
    resetViewButton.addEventListener("click", resetView);

    palette.addEventListener("click", function (event) {
      var button = event.target.closest(".terrain-chip");
      if (!button) return;
      activeTerrain = button.dataset.terrain;
      palette.querySelectorAll(".terrain-chip").forEach(function (chip) {
        chip.classList.toggle("is-active", chip === button);
      });
      modeSelect.value = "paint";
      status.textContent = "Paint mode: click or drag hexes to paint " +
        terrainById(activeTerrain).label + ".";
    });

    modeSelect.addEventListener("change", function () {
      status.textContent = modeSelect.value === "select"
        ? "Select mode: click a hex to open its notes."
        : modeSelect.value === "pan"
          ? "Pan mode: drag the map in any direction."
          : "Paint mode: click or drag hexes to paint terrain.";
    });

    inspectorClose.addEventListener("click", function () {
      selectedKey = null;
      inspector.hidden = true;
      renderMap();
      updateHover(null);
    });

    inspectorTerrain.addEventListener("change", function () {
      if (!selectedKey) return;
      pushHistory();
      if (inspectorTerrain.value === "wilds") delete state.terrain[selectedKey];
      else state.terrain[selectedKey] = inspectorTerrain.value;
      inspectorDirty = true;
      renderMap();
      updateHover(selectedKey);
      saveState("Updated hex terrain.");
    });

    inspectorLabel.addEventListener("input", function () {
      if (!selectedKey) return;
      var value = inspectorLabel.value.trim();
      if (value) state.labels[selectedKey] = value;
      else delete state.labels[selectedKey];
      markInspectorDirty("Label updated.");
      updateHover(selectedKey);
    });

    inspectorNotes.addEventListener("input", function () {
      if (!selectedKey) return;
      var value = inspectorNotes.value.trim();
      if (value) state.notes[selectedKey] = value;
      else delete state.notes[selectedKey];
      markInspectorDirty("Notes updated.");
      updateInspectorSummary();
      updateHover(selectedKey);
    });

    featureAdd.addEventListener("click", function () {
      if (!selectedKey) return;
      var id = inspectorFeature.value;
      var feature = featureById(id);
      if (!feature) return;
      var current = (state.features[selectedKey] || []).slice();
      if (current.indexOf(id) !== -1) {
        status.textContent = feature.label + " is already on this hex.";
        return;
      }
      pushHistory();
      current.push(id);
      state.features[selectedKey] = current;
      renderInspectorFeatures();
      renderMap();
      updateHover(selectedKey);
      saveState("Added " + feature.label + ".");
    });
    undoButton.addEventListener("click", function () {
      if (!history.length) {
        status.textContent = "Nothing to undo.";
        status.dataset.kind = "";
        return;
      }
      applySnapshot(history.pop());
      if (selectedKey) updateInspector();
      renderMap();
      saveState("Undid the last map change.");
    });

    function visibleKeys() {
      var range = visibleRange();
      var keys = [];
      for (var q = range.qMin; q <= range.qMax; q += 1) {
        for (var r = range.rMin; r <= range.rMax; r += 1) {
          var center = hexScreenPoint(q, r);
          if (center.x < -HEX_SIZE || center.x > HEX_VIEW_W + HEX_SIZE ||
              center.y < -HEX_SIZE || center.y > HEX_VIEW_H + HEX_SIZE) continue;
          keys.push(keyFor(q, r));
        }
      }
      return keys;
    }

    randomButton.addEventListener("click", function () {
      pushHistory();
      var ids = HEX_TERRAIN.map(function (terrain) { return terrain.id; });
      var randomized = 0;
      visibleKeys().forEach(function (key) {
        var id = ids[Math.floor(Math.random() * ids.length)];
        if (id === "wilds") delete state.terrain[key];
        else state.terrain[key] = id;
        randomized += 1;
      });
      if (selectedKey) updateInspector();
      renderMap();
      saveState("Randomized the terrain of " + randomized +
        " visible hex" + (randomized === 1 ? "" : "es") + "; labels and notes kept.");
    });

    rollButton.addEventListener("click", function () {
      var result = rollArrayTable(BOOK.dm.zoneTable);
      if (!result.row) {
        status.textContent = "Rolled " + result.roll + ", but no zone matched.";
        return;
      }
      status.textContent = "Zone roll " + result.roll + ": " + result.row[1];
      status.dataset.kind = "ok";
    });

    exportButton.addEventListener("click", function () {
      state.view = {
        panX: state.view.panX,
        panY: state.view.panY,
        zoom: state.view.zoom
      };
      var blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
      var url = URL.createObjectURL(blob);
      var anchor = make("a");
      anchor.href = url;
      anchor.download = "blackout-hex-map.json";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      saveState("Exported blackout-hex-map.json.");
    });

    importInput.addEventListener("change", function () {
      var file = importInput.files && importInput.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.addEventListener("load", function () {
        try {
          if (!loadState(JSON.parse(reader.result))) {
            throw new Error("That file does not contain a hex map.");
          }
          selectedKey = null;
          inspector.hidden = true;
          renderMap();
          saveState("Imported " + file.name + ".");
        } catch (error) {
          status.textContent = "Import failed: " + error.message;
          status.dataset.kind = "error";
        }
      });
      reader.readAsText(file);
      importInput.value = "";
    });

    clearButton.addEventListener("click", function () {
      if (!window.confirm("Clear all terrain, labels, notes, and features?")) return;
      pushHistory();
      state.terrain = {};
      state.labels = {};
      state.notes = {};
      state.features = {};
      state.view = { panX: 0, panY: 0, zoom: 1 };
      selectedKey = null;
      inspector.hidden = true;
      renderMap();
      updateHover(null);
      saveState("Cleared the map. The origin is 0,0.");
    });
    var terrainLegend = make("section", "side-panel hex-legend");
    terrainLegend.appendChild(make("h2", "", "Terrain"));
    var terrainList = make("ul", "hex-legend__list");
    HEX_TERRAIN.forEach(function (terrain) {
      var item = make("li");
      var swatch = make("span", "hex-legend__swatch");
      swatch.style.background = terrain.color;
      item.appendChild(swatch);
      item.appendChild(make("span", "", terrain.label));
      terrainList.appendChild(item);
    });
    terrainLegend.appendChild(terrainList);
    aside.appendChild(terrainLegend);

    var featureLegend = make("section", "side-panel hex-legend");
    featureLegend.appendChild(make("h2", "", "Map features"));
    var featureList = make("ul", "hex-legend__list hex-feature-legend");
    HEX_FEATURES.forEach(function (feature) {
      var item = make("li");
      var glyph = make("span", "hex-feature-legend__glyph", feature.glyph);
      glyph.style.color = feature.color;
      item.appendChild(glyph);
      item.appendChild(make("span", "", feature.label));
      featureList.appendChild(item);
    });
    featureLegend.appendChild(featureList);
    aside.appendChild(featureLegend);

    var legend = make("section", "side-panel");
    legend.appendChild(make("h2", "", "Zone procedure"));
    legend.appendChild(make("p", "", "Roll a zone type when the crew enters unexplored ground. One hex is about three miles and two hours; explored hexes take one hour, roads halve that again."));
    legend.appendChild(el("a", "button button--ghost", "Travel rules",
      chapterHref("travel-and-cycles")));
    aside.appendChild(legend);

    chapterEl.appendChild(layout);
    window.addEventListener("resize", scheduleRender);

    renderMap();
    updateHover(null);
    document.title = "Hex map — Welcome to the Blackout";
  }

  /* ---------- DM screen ---------- */

  var DM_DIE_OPTIONS = ["d6", "2d6", "3d6", "d66", "d666", "d100"];
  var DM_MAX_CUSTOM_TABLES = 40;
  var DM_MAX_CUSTOM_ROWS = 100;
  var dmTableSeq = 0;

  function dmNewTableId() {
    dmTableSeq += 1;
    return "table-" + Date.now().toString(36) + "-" + dmTableSeq;
  }

  function dmShortText(value, max) {
    var text = String(value === undefined || value === null ? "" : value)
      .replace(/\s+/g, " ")
      .trim();
    var limit = max || 260;
    if (text.length <= limit) return text;
    var cut = text.slice(0, limit);
    var space = cut.lastIndexOf(" ");
    if (space > limit * 0.6) cut = cut.slice(0, space);
    return cut.replace(/[\s,;:.\-–—]+$/, "") + "…";
  }

  function dmNormalizeDie(spec) {
    var value = String(spec || "").toLowerCase().replace(/\s+/g, "");
    if (DM_DIE_OPTIONS.indexOf(value) !== -1) return value;
    return /^\d*d\d+$/.test(value) ? value : "";
  }

  function dmNormalizeRange(value) {
    var match = String(value || "").replace(/[–—]/g, "-").trim()
      .match(/^(\d+)(?:\s*-\s*(\d+))?(\+)?$/);
    if (!match) return "";
    var low = Number(match[1]);
    var high = match[2] ? Number(match[2]) : low;
    if (!match[3] && high < low) return "";
    if (match[3]) return low + "+";
    return match[2] ? low + "-" + high : String(low);
  }

  function dmRangeMatches(range, total) {
    var match = String(range || "").replace(/[–—]/g, "-").trim()
      .match(/^(\d+)(?:\s*-\s*(\d+))?(\+)?$/);
    if (!match) return false;
    var low = Number(match[1]);
    var high = match[2] ? Number(match[2]) : low;
    return match[3] ? total >= low : total >= low && total <= high;
  }

  function dmRollDie(spec) {
    var value = dmNormalizeDie(spec) || "2d6";
    if (value === "d666") {
      var digits = [dice(1, 6), dice(1, 6), dice(1, 6)];
      return {
        total: digits[0] * 100 + digits[1] * 10 + digits[2],
        display: "d666: " + digits.join(" · ")
      };
    }
    if (value === "d66") {
      var pair = [dice(1, 6), dice(1, 6)];
      return {
        total: pair[0] * 10 + pair[1],
        display: "d66: " + pair.join(" · ")
      };
    }
    var match = value.match(/^(\d*)d(\d+)$/);
    var count = match[1] ? Number(match[1]) : 1;
    var sides = Number(match[2]);
    var total = dice(count, sides);
    return { total: total, display: value + ": " + total };
  }

  function dmArrayRow(rows, total) {
    return (rows || []).find(function (row) {
      return Array.isArray(row) && dmRangeMatches(row[0], total);
    }) || null;
  }

  function dmObjectRow(rows, total) {
    return (rows || []).find(function (row) {
      return row && dmRangeMatches(row.range, total);
    }) || null;
  }

  function dmRuleEntry(group, title, tip, paragraphs, chapter, key) {
    var body = (paragraphs || []).filter(function (paragraph) {
      return paragraph !== undefined && paragraph !== null && String(paragraph).trim();
    });
    return {
      key: String(group) + "::" + String(key || title),
      group: group,
      title: title,
      tip: dmShortText(tip || body[0], 260),
      paragraphs: body,
      chapter: chapter || ""
    };
  }

  function dmRuleGroups() {
    var dm = BOOK.dm || {};
    var groups = [];
    var core = [
      ["Checks", "Roll a d6 pool equal to the relevant Attribute. 4–5 = success; 6 = crit. Difficulty removes a d6; Ease adds one.",
       "The Attribute is the pool; modifiers change the number of dice. A 6 is a critical success. Use the same pool for skills when the GM calls for an Attribute check.", "attributes-and-defenses"],
      ["Attacks", "Melee uses MEL; ranged uses BLS. Successes are Hits. Damage = per-hit × maximum Hits. Ranged attacks count against Limit.",
       "Roll the Attribute pool. Each 4–6 is a Hit, but the weapon’s max Hits caps how many apply. Apply weapon tags before damage. A ranged weapon that has attacked Limit times must be reloaded.", "attacking-and-defending"],
      ["Carto defense", "Roll AGL + Armor; successes reduce an enemy attack. Heavy armor drops AGL; Medium is −1 AGL; ranged is −2 AGL.",
       "Enemies do not roll attacks. The carto rolls Defense: AGL + Armor. Heavy body armor prevents adding AGL; Medium subtracts 1 AGL; ranged attacks subtract 2 AGL. Rend reduces Armor dice, never below 1.", "attacking-and-defending"],
      ["Stress & rest", "Stress threshold = WIT + SOL. At threshold: Broken. Rest: 1 Ration, 3+BOD Fatigue/hour, −1 Stress/hour. Downtime resets.",
       "Broken cartos have Difficulty on all rolls. A Rest consumes 1 Ration; each hour restores 3 + BOD Fatigue and removes 1 Stress. A full cycle of Safe Zone Downtime restores maximum Fatigue, clears Stress, and removes Broken. Downtime also removes one exhaustion stage.", "stress"],
      ["Renown", "1 per newly explored Zone; 1 per Safe Zone amenity, upgrade, or objective. Bypassed enemy = set Renown; defeated = ×2. Spend on Traits during Safe Zone Downtime.",
       "Renown from enemies and objectives is split among the crew. Each enemy defeated awards twice its set Renown; an enemy bypassed awards its set value. Outnumbered crews gain bonus Renown. Traits cost Renown and only one Trait can be unlocked per Downtime.", "renown-and-traits"],
      ["Mags & fire", "Ranged weapon: Limit attack actions per Mag. Reload consumes a Mag. Half or more 1s on the attack roll = misfire; take Misfire Fix.",
       "Only one shot is counted per attack roll regardless of dice rolled. Reloading an unemptied Mag wastes the remaining ammunition. A misfire prevents use until the Misfire Fix Action is taken. Archery uses arrows/quivers instead of Mags.", "major-and-minor-actions"],
      ["Cover", "Half-obscured: +1 Defense and one automatic AGL success. Obscured: +2 Armor and two automatic AGL successes. Not cumulative.",
       "Take Cover makes a carto half-obscured until the start of their next turn; if already half-obscured, they become obscured. Fully obscured creatures cannot be targeted. Cover is not cumulative with itself.", "conditions"],
      ["Travel", "Unexplored Zone: 2 hours. Explored Zone: 1 hour; roads halve that. Eight hours — roughly four explored Zones — is one cycle.",
       "Seriously Difficult Terrain adds 1 hour. Zones are roughly three miles across. Resting for more than four hours in one Zone can attract unwanted attention; a cycle is the standard recovery/travel rhythm.", "travel-and-cycles"]
    ];

    groups.push({
      id: "core",
      title: "Core checks",
      items: core.map(function (entry) {
        return dmRuleEntry("Core checks", entry[0], entry[1], [entry[1], entry[2]],
          entry[3], entry[0]);
      })
    });

    groups.push({
      id: "conditions",
      title: "Conditions",
      items: (dm.conditions || []).map(function (condition) {
        return dmRuleEntry("Conditions", condition.name, condition.text, [condition.text],
          "conditions", condition.name);
      })
    });

    var actionGroups = {};
    (dm.actions || []).forEach(function (action) {
      var category = action.category || "Actions";
      actionGroups[category] = actionGroups[category] || [];
      actionGroups[category].push(action);
    });
    Object.keys(actionGroups).forEach(function (category) {
      groups.push({
        id: "actions-" + slugify(category),
        title: category,
        items: actionGroups[category].map(function (action) {
          return dmRuleEntry(category, action.name, action.text, [action.text],
            "major-and-minor-actions", action.name);
        })
      });
    });

    groups.push({
      id: "travel",
      title: "Travel & light",
      items: [
        dmRuleEntry("Travel & light", "Distance",
          "Melee, close, far, v far, distant. A Move Action shifts one range; Difficult Terrain makes it a Major Action. Most fights start at far range.",
          dm.distance, "distance-and-light", "distance"),
        dmRuleEntry("Travel & light", "Light",
          "Dim light: far-range interactions have Difficulty and v-far creatures are blind. Bright light: creatures in melee are blind and ranged attacks at close have Difficulty.",
          dm.light, "distance-and-light", "light"),
        dmRuleEntry("Travel & light", "Travel & cycles",
          "Unexplored Zone: 2 hours. Explored Zone: 1 hour; roads halve that. Seriously Difficult Terrain adds 1 hour. Eight hours — about four explored Zones — is one cycle.",
          dm.travel, "travel-and-cycles", "travel"),
        dmRuleEntry("Travel & light", "Rests",
          "A Rest consumes 1 Ration. Each hour, a damaged character regains 3 + BOD Fatigue and loses 1 Stress. Full recovery requires a Safe Zone Downtime of one cycle.",
          dm.rest, "rests-and-downtime", "rests")
      ]
    });

    groups.push({
      id: "exhaustion",
      title: "Exhaustion",
      items: (dm.exhaustion || []).map(function (stage) {
        var title = "Stage " + stage.stage;
        return dmRuleEntry("Exhaustion", title, stage.text, [stage.text],
          "getting-wasted/exhaustion", title);
      })
    });

    if (RULES && RULES.weaponTagDefinitions) {
      groups.push({
        id: "tags",
        title: "Weapon & armor tags",
        items: Object.keys(RULES.weaponTagDefinitions).sort().map(function (key) {
          var text = RULES.weaponTagDefinitions[key];
          return dmRuleEntry("Weapon & armor tags", key, text, [text],
            "melee-weapons", key);
        })
      });
    }

    return groups.filter(function (group) {
      return group.items.length > 0;
    });
  }

  function dmBindRuleTooltips(lookup) {
    var tip = null;
    var active = null;

    function ensureTip() {
      if (tip) return tip;
      tip = make("div", "term-tooltip dm-rule-tooltip");
      tip.id = "dm-rule-tooltip";
      tip.setAttribute("role", "tooltip");
      tip.hidden = true;
      body.appendChild(tip);
      return tip;
    }

    function hide() {
      if (tip) tip.hidden = true;
      active = null;
    }

    function show(button) {
      var entry = lookup[button.getAttribute("data-rule-key")];
      if (!entry) return;
      var node = ensureTip();
      var detail = entry.paragraphs.join(" ").length > entry.tip.length + 24
        ? " Click for the full rule."
        : " Click to keep it open.";
      node.textContent = entry.tip + detail;
      node.hidden = false;
      var rect = button.getBoundingClientRect();
      var width = node.offsetWidth;
      var height = node.offsetHeight;
      var left = Math.min(Math.max(8, rect.left), window.innerWidth - width - 8);
      var top = rect.bottom + 6;
      if (top + height > window.innerHeight - 8) {
        top = Math.max(8, rect.top - height - 6);
      }
      node.style.left = left + "px";
      node.style.top = top + "px";
      active = button;
    }

    document.addEventListener("mouseover", function (event) {
      var button = event.target.closest(".dm-rule");
      if (!button || active === button) return;
      show(button);
    });
    document.addEventListener("mouseout", function (event) {
      var button = event.target.closest(".dm-rule");
      if (!button) return;
      if (event.relatedTarget && button.contains(event.relatedTarget)) return;
      hide();
    });
    document.addEventListener("focusin", function (event) {
      var button = event.target.closest(".dm-rule");
      if (button) show(button);
    });
    document.addEventListener("focusout", function (event) {
      if (event.target.closest(".dm-rule")) hide();
    });
    document.addEventListener("click", hide);
    document.addEventListener("scroll", hide, true);
    window.addEventListener("scroll", hide, { passive: true });
    window.addEventListener("resize", hide);
  }

  function dmRuleWindows(onChange) {
    var layer = null;
    var windows = {};
    var zCounter = 220;
    var titleSeq = 0;
    var notify = typeof onChange === "function" ? onChange : function () {};

    window.addEventListener("resize", function () {
      Object.keys(windows).forEach(function (key) {
        var win = windows[key].win;
        var left = parseFloat(win.style.left) || 0;
        var top = parseFloat(win.style.top) || 0;
        var maxLeft = Math.max(8, window.innerWidth - 96);
        var maxTop = Math.max(8, window.innerHeight - 44);
        if (left > maxLeft) win.style.left = Math.round(maxLeft) + "px";
        if (top > maxTop) win.style.top = Math.round(maxTop) + "px";
      });
    });

    function syncCount() {
      var count = Object.keys(windows).length;
      notify(count);
    }

    function ensureLayer() {
      if (layer && layer.parentNode) return layer;
      layer = make("div", "dm-windows");
      layer.id = "dm-windows";
      body.appendChild(layer);
      return layer;
    }

    function raise(win) {
      zCounter += 1;
      win.style.zIndex = String(zCounter);
      Object.keys(windows).forEach(function (key) {
        var record = windows[key];
        record.win.classList.toggle("dm-window--active", record.win === win);
      });
    }

    function place(win, anchor) {
      var width = Math.min(430, Math.max(300, window.innerWidth * 0.32));
      var height = Math.min(420, Math.max(240, window.innerHeight * 0.48));
      win.style.width = Math.round(width) + "px";
      win.style.height = Math.round(height) + "px";
      var left;
      var top;
      if (anchor) {
        var rect = anchor.getBoundingClientRect();
        left = rect.right + 12;
        top = rect.top - 8;
      } else {
        left = (window.innerWidth - width) / 2;
        top = 88;
      }
      if (left + width > window.innerWidth - 12) {
        left = window.innerWidth - width - 12;
      }
      var cascade = Object.keys(windows).length % 6;
      left += cascade * 14;
      top += cascade * 12;
      left = Math.min(Math.max(8, left), Math.max(8, window.innerWidth - width - 12));
      top = Math.min(Math.max(8, top), Math.max(8, window.innerHeight - height - 12));
      win.style.left = Math.round(left) + "px";
      win.style.top = Math.round(top) + "px";
    }

    function close(key) {
      var record = windows[key];
      if (!record) return;
      var hadFocus = record.win.contains(document.activeElement);
      window.removeEventListener("pointermove", record.onMove);
      window.removeEventListener("pointerup", record.onUp);
      window.removeEventListener("pointercancel", record.onUp);
      record.win.remove();
      delete windows[key];
      syncCount();
      if (hadFocus && record.anchor && document.contains(record.anchor)) {
        record.anchor.focus();
      }
    }

    function closeAll() {
      Object.keys(windows).forEach(close);
    }

    function open(entry, anchor) {
      var existing = windows[entry.key];
      if (existing) {
        raise(existing.win);
        existing.win.classList.remove("dm-window--pulse");
        void existing.win.offsetWidth;
        existing.win.classList.add("dm-window--pulse");
        existing.win.focus();
        return;
      }

      ensureLayer();
      titleSeq += 1;
      var titleId = "dm-window-title-" + titleSeq;
      var win = make("section", "dm-window");
      win.setAttribute("role", "dialog");
      win.setAttribute("aria-modal", "false");
      win.setAttribute("aria-labelledby", titleId);
      win.tabIndex = -1;

      var head = make("header", "dm-window__head");
      var heading = make("h2", "dm-window__title", entry.title);
      heading.id = titleId;
      head.appendChild(heading);
      head.appendChild(make("span", "chip dm-window__group", entry.group));
      var closeButton = make("button", "dm-window__close", "×");
      closeButton.type = "button";
      closeButton.setAttribute("aria-label", "Close " + entry.title);
      head.appendChild(closeButton);
      win.appendChild(head);

      var bodyWrap = make("div", "dm-window__body");
      if (entry.paragraphs.length) {
        entry.paragraphs.forEach(function (paragraph) {
          bodyWrap.appendChild(makeRich("p", "", paragraph));
        });
      } else {
        bodyWrap.appendChild(make("p", "empty-state", "No further detail is recorded for this rule."));
      }
      win.appendChild(bodyWrap);

      if (entry.chapter) {
        var foot = make("footer", "dm-window__foot");
        foot.appendChild(el("a", "dm-window__link", "Read the full rules chapter",
          chapterHref(entry.chapter)));
        win.appendChild(foot);
      }

      win.appendChild(make("span", "dm-window__grip", ""));
      layer.appendChild(win);
      place(win, anchor);

      var drag = null;
      function onMove(event) {
        if (!drag) return;
        var left = drag.left + event.clientX - drag.startX;
        var top = drag.top + event.clientY - drag.startY;
        left = Math.min(Math.max(-win.offsetWidth + 96, left), window.innerWidth - 96);
        top = Math.min(Math.max(0, top), window.innerHeight - 44);
        win.style.left = Math.round(left) + "px";
        win.style.top = Math.round(top) + "px";
      }
      function onUp() {
        drag = null;
      }

      head.addEventListener("pointerdown", function (event) {
        if (event.button !== 0 || event.target.closest("button, a")) return;
        raise(win);
        drag = {
          startX: event.clientX,
          startY: event.clientY,
          left: parseFloat(win.style.left) || 0,
          top: parseFloat(win.style.top) || 0
        };
        event.preventDefault();
      });
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
      win.addEventListener("pointerdown", function () { raise(win); });
      win.addEventListener("keydown", function (event) {
        if (event.key === "Escape") {
          event.stopPropagation();
          close(entry.key);
        }
      });
      closeButton.addEventListener("click", function (event) {
        event.stopPropagation();
        close(entry.key);
      });

      windows[entry.key] = {
        win: win,
        onMove: onMove,
        onUp: onUp,
        anchor: anchor && document.contains(anchor) ? anchor : null
      };
      raise(win);
      syncCount();
      try {
        win.focus({ preventScroll: true });
      } catch (error) {
        win.focus();
      }
    }

    return {
      open: open,
      close: close,
      closeAll: closeAll,
      count: function () { return Object.keys(windows).length; }
    };
  }

  function dmBuildRulesPanel(openRule) {
    var lookup = {};
    var panel = make("section", "dm-panel dm-panel--rules");
    panel.id = "dm-rules";

    var head = make("div", "dm-panel__head dm-rules-head");
    head.appendChild(make("h2", "", "Rules"));
    var closeAll = make("button", "button button--tiny button--ghost dm-rules-close", "Close all");
    closeAll.type = "button";
    closeAll.hidden = true;
    head.appendChild(closeAll);
    panel.appendChild(head);
    panel.appendChild(make("p", "dm-rules-hint",
      "Hover a name for a summary. Click it to open a movable window; keep as many open as you need."));

    var host = make("div", "dm-rules-groups");
    dmRuleGroups().forEach(function (group) {
      var details = make("details", "dm-rules-group");
      details.open = true;
      var summary = make("summary", "dm-rules-group__head");
      summary.appendChild(make("span", "dm-rules-group__title", group.title));
      summary.appendChild(make("span", "dm-rules-group__count", String(group.items.length)));
      details.appendChild(summary);

      var list = make("div", "dm-rules-list");
      group.items.forEach(function (entry) {
        lookup[entry.key] = entry;
        var button = make("button", "dm-rule");
        button.type = "button";
        button.setAttribute("data-rule-key", entry.key);
        button.setAttribute("aria-haspopup", "dialog");
        button.appendChild(make("span", "dm-rule__name", entry.title));
        button.appendChild(makeRich("span", "dm-rule__print", entry.paragraphs.join(" ")));
        button.addEventListener("click", function () {
          openRule(entry, button);
        });
        list.appendChild(button);
      });
      details.appendChild(list);
      host.appendChild(details);
    });
    panel.appendChild(host);

    return { panel: panel, lookup: lookup, closeAll: closeAll };
  }

  function dmSanitizeCustomTables(list) {
    if (!Array.isArray(list)) return [];
    var used = {};
    var tables = [];
    list.slice(0, DM_MAX_CUSTOM_TABLES).forEach(function (candidate) {
      if (!candidate || typeof candidate !== "object") return;
      var label = String(candidate.label || "").replace(/\s+/g, " ").trim().slice(0, 80);
      if (!label) return;
      var die = dmNormalizeDie(candidate.die) || "2d6";
      var rows = [];
      (Array.isArray(candidate.rows) ? candidate.rows : []).slice(0, DM_MAX_CUSTOM_ROWS)
        .forEach(function (row) {
          if (!row || typeof row !== "object") return;
          var range = dmNormalizeRange(row.range);
          var text = String(row.text || "").replace(/\s+/g, " ").trim().slice(0, 200);
          if (range && text) rows.push({ range: range, text: text });
        });
      if (!rows.length) return;
      var id = String(candidate.id || "").trim() || dmNewTableId();
      while (used[id]) id = dmNewTableId();
      used[id] = true;
      tables.push({ id: id, label: label, die: die, rows: rows });
    });
    return tables;
  }

  function dmResult(container, kind, title, roll, body, monster, tableLabel) {
    container.replaceChildren();
    container.hidden = false;
    container.className = "roll-result dm-roll-result roll-result--" + kind;
    var kicker = make("p", "chapter__kicker dm-roll-result__kicker");
    kicker.appendChild(make("span", "", tableLabel || "Roll"));
    kicker.appendChild(make("span", "", roll || ""));
    container.appendChild(kicker);
    container.appendChild(make("h2", "roll-result__title", title));
    if (body) container.appendChild(make("p", "roll-result__body", body));
    if (monster) {
      var card = make("div", "roll-result__creature");
      card.appendChild(make("span", "chip", "Bestiary · p. " + monster.page));
      card.appendChild(make("span", "chip", "BOD " + statValue(monster.attributes.BOD) +
        " · AGL " + statValue(monster.attributes.AGL) +
        " · SOL " + statValue(monster.attributes.SOL) +
        " · WIT " + statValue(monster.attributes.WIT)));
      card.appendChild(el("a", "button button--ghost button--tiny",
        "Open " + displayTitle(monster.name), bestiaryHref(monster.slug)));
      container.appendChild(card);
    }
  }

  function encounterTablePrefix(table) {
    var prefixes = {};
    (table && table.rows ? table.rows : []).forEach(function (row) {
      var match = String(row.roll || "").match(/^(\d)/);
      if (match) prefixes[match[1]] = true;
    });
    var keys = Object.keys(prefixes);
    return keys.length === 1 ? Number(keys[0]) : null;
  }

  function rollEncounterRow(table) {
    var spec = String((table.header && table.header[0]) || "d666").toLowerCase();
    var total;
    var display;
    if (spec.indexOf("d666") !== -1) {
      // Each d666 encounter table covers one hundreds band (2xx beasts, 3xx
      // humanoids, and so on), so roll the last two dice inside that band.
      var prefix = encounterTablePrefix(table);
      var digits = prefix
        ? [prefix, dice(1, 6), dice(1, 6)]
        : [dice(1, 6), dice(1, 6), dice(1, 6)];
      total = digits[0] * 100 + digits[1] * 10 + digits[2];
      display = "d666" + (prefix ? " (" + prefix + "xx)" : "") + ": " +
        digits.join(" · ") + " → " + total;
    } else {
      var match = spec.match(/(\d+)d(\d+)/);
      var count = match ? Number(match[1]) : 2;
      var sides = match ? Number(match[2]) : 6;
      total = dice(count, sides);
      display = count + "d" + sides + ": " + total;
    }
    var row = table.rows.find(function (candidate) {
      var range = String(candidate.roll).match(/^(\d+)(?:-(\d+))?(\+)?$/);
      if (!range) return false;
      var low = Number(range[1]);
      var high = range[2] ? Number(range[2]) : low;
      return range[3] ? total >= low : total >= low && total <= high;
    });
    return { total: total, display: display, row: row || null };
  }


  function createDmRoller(options) {
    options = options || {};
    var panels = BOOK.encounters && BOOK.encounters.tables ? BOOK.encounters.tables : [];
    var builtinTables = BOOK.rollTables || [];
    var requested = options.table || new URLSearchParams(window.location.search).get("table");
    var table = panels.find(function (candidate) {
      return candidate.label === requested;
    }) || panels[0] || null;
    var notify = typeof options.onChange === "function" ? options.onChange : function () {};
    var customTables = [];
    var state = { table: table ? table.label : "", allTable: "b0", history: [] };

    var panel = make("section", "dm-panel dm-panel--encounters dm-panel--rolling");
    panel.id = "dm-encounters";
    var panelHead = make("div", "dm-panel__head");
    panelHead.appendChild(make("h2", "", "Roller"));
    panelHead.appendChild(make("span", "chip", "encounters · tables · weather"));
    panel.appendChild(panelHead);

    var encounterSection = make("section", "dm-roll-section");
    var encounterHead = make("div", "dm-roll-section__head");
    encounterHead.appendChild(make("h3", "", "Encounter"));
    encounterHead.appendChild(make("span", "dm-roll-section__meta", "d666 tables"));
    encounterSection.appendChild(encounterHead);

    var encounterResult = make("section", "roll-result dm-roll-result");
    encounterResult.hidden = true;
    encounterResult.setAttribute("aria-live", "polite");
    var encounterSelect = null;
    var encounterDetails = null;

    function showEncounterTable() {
      if (!encounterDetails || !table) return;
      encounterDetails.replaceChildren();
      encounterDetails.appendChild(make("summary", "",
        table.label + " · " + table.rows.length + " entries"));
      encounterDetails.appendChild(renderTable({
        header: table.header,
        rows: table.rows.map(function (row) { return [row.roll, row.text]; }),
        page: table.page || 0
      }));
    }

    function rollEncounter() {
      if (!table) return;
      var rolled = rollEncounterRow(table);
      if (!rolled.row) {
        dmResult(encounterResult, "error", "No encounter on that roll", rolled.display,
          "The table has no entry covering " + rolled.total + ". Roll again.", null, table.label);
        return;
      }
      var row = rolled.row;
      var monster = row.creature ? bestiaryBySlug.get(row.creature) : null;
      var count = rollFormula(row.count);
      var title = row.creatureName || row.tag || "Encounter";
      if (row.creatureName && count !== null) title = count + " × " + row.creatureName;
      var facts = [];
      if (count !== null) facts.push("Count rolled: " + count + " (" + row.count + ")");
      if (row.renown !== null && row.renown !== undefined) facts.push("Renown " + row.renown);
      var body = row.text + (facts.length ? " — " + facts.join(" · ") : "");
      dmResult(encounterResult, "encounter", title, rolled.display, body, monster, table.label);
      addHistory({ roll: rolled.display, title: title });
    }

    if (table) {
      var encounterControls = make("div", "generator-controls generator-controls--dm");
      var encounterField = make("label", "field");
      encounterField.appendChild(make("span", "field__label", "Encounter table"));
      encounterSelect = make("select", "input");
      panels.forEach(function (candidate) {
        var option = make("option", "", candidate.label);
        option.value = candidate.label;
        encounterSelect.appendChild(option);
      });
      encounterSelect.value = table.label;
      encounterField.appendChild(encounterSelect);
      encounterControls.appendChild(encounterField);

      var rollButton = make("button", "button", "Roll encounter");
      rollButton.type = "button";
      encounterControls.appendChild(rollButton);

      var quick = make("div", "dm-roll-quick");
      var weatherButton = make("button", "button button--ghost button--tiny", "Weather");
      weatherButton.type = "button";
      var zoneButton = make("button", "button button--ghost button--tiny", "Zone");
      zoneButton.type = "button";
      quick.appendChild(weatherButton);
      quick.appendChild(zoneButton);
      encounterControls.appendChild(quick);
      encounterSection.appendChild(encounterControls);
      encounterSection.appendChild(encounterResult);

      encounterDetails = make("details", "source-details table-details dm-table-view");
      encounterSection.appendChild(encounterDetails);
      panel.appendChild(encounterSection);

      rollButton.addEventListener("click", rollEncounter);
      encounterSelect.addEventListener("change", function () {
        table = panels.find(function (candidate) {
          return candidate.label === encounterSelect.value;
        }) || panels[0];
        state.table = table.label;
        showEncounterTable();
        if (options.updateUrl !== false) {
          var url = new URL(window.location.href);
          url.searchParams.set("table", table.label);
          window.history.replaceState({}, "", url);
        }
        notify();
      });

      weatherButton.addEventListener("click", function () {
        var rolled = dmRollDie("2d6");
        var row = dmArrayRow(BOOK.dm.weatherTable.rows, rolled.total);
        if (!row) return;
        dmResult(encounterResult, "weather", row[1], rolled.display,
          "Weather phenomena for the next cycle.", null, "Weather");
        addHistory({ roll: rolled.display, title: row[1] });
      });

      zoneButton.addEventListener("click", function () {
        var rolled = dmRollDie("d66");
        var row = dmArrayRow(BOOK.dm.zoneTable.rows, rolled.total);
        if (!row) return;
        dmResult(encounterResult, "zone", row[1], rolled.display,
          "The next unexplored hex the crew enters.", null, "Zone type");
        addHistory({ roll: rolled.display, title: row[1] });
      });
    } else {
      encounterSection.appendChild(make("p", "empty-state", "No encounter tables are available."));
      panel.appendChild(encounterSection);
    }

    /* Built-in roll tables */
    var tableSection = make("section", "dm-roll-section");
    var tableHead = make("div", "dm-roll-section__head");
    tableHead.appendChild(make("h3", "", "Table roller"));
    tableHead.appendChild(make("span", "dm-roll-section__meta",
      builtinTables.length + " built-in"));
    tableSection.appendChild(tableHead);

    var tableResult = make("section", "roll-result dm-roll-result");
    tableResult.hidden = true;
    tableResult.setAttribute("aria-live", "polite");
    var allSelect = null;
    var tableDetails = null;

    function showAllTable() {
      if (!tableDetails || !allSelect) return;
      var selected = builtinTables[Number(allSelect.value)] || builtinTables[0];
      if (!selected) return;
      tableDetails.replaceChildren();
      tableDetails.appendChild(make("summary", "",
        selected.label + " · " + selected.die + " · p. " + selected.page));
      tableDetails.appendChild(renderTable({
        header: selected.header,
        rows: selected.rows,
        page: selected.page
      }));
      tableDetails.appendChild(el("a", "button button--ghost button--tiny",
        "Read the chapter", chapterHref(selected.chapter)));
    }

    function rollBuiltinTable() {
      if (!allSelect) return;
      var selected = builtinTables[Number(allSelect.value)] || builtinTables[0];
      if (!selected) return;
      var rolled = dmRollDie(selected.die);
      var row = (selected.rows || []).find(function (candidate) {
        return dmRangeMatches(candidate[selected.rollIndex], rolled.total);
      }) || null;
      if (!row) {
        dmResult(tableResult, "error", "No row on that roll", rolled.display,
          "Rolled " + rolled.total + ", which the table does not cover.", null, selected.label);
        return;
      }
      var text = row[selected.textIndex] || "";
      var tag = selected.tagIndex !== null && selected.tagIndex !== undefined
        ? row[selected.tagIndex] : "";
      var title = tag || text;
      var body = tag ? text : "p. " + selected.page;
      dmResult(tableResult, "table", title, rolled.display, body, null, selected.label);
      addHistory({ roll: rolled.display, title: title });
    }

    if (builtinTables.length) {
      var tableControls = make("div", "generator-controls generator-controls--dm");
      var tableField = make("label", "field");
      tableField.appendChild(make("span", "field__label", "Roll table"));
      allSelect = make("select", "input");
      builtinTables.forEach(function (candidate, index) {
        var option = make("option", "", candidate.label + " · " + candidate.die);
        option.value = String(index);
        allSelect.appendChild(option);
      });
      tableField.appendChild(allSelect);
      tableControls.appendChild(tableField);
      var tableRollButton = make("button", "button", "Roll table");
      tableRollButton.type = "button";
      tableControls.appendChild(tableRollButton);
      tableSection.appendChild(tableControls);
      tableSection.appendChild(tableResult);

      tableDetails = make("details", "source-details table-details dm-table-view");
      tableSection.appendChild(tableDetails);
      panel.appendChild(tableSection);

      allSelect.addEventListener("change", function () {
        state.allTable = "b" + allSelect.value;
        showAllTable();
        notify();
      });
      tableRollButton.addEventListener("click", rollBuiltinTable);
    } else {
      tableSection.appendChild(make("p", "empty-state", "No roll tables are available."));
      panel.appendChild(tableSection);
    }

    /* Custom tables */
    var customSection = make("section", "dm-roll-section dm-roll-section--custom");
    var customHead = make("div", "dm-roll-section__head");
    customHead.appendChild(make("h3", "", "My tables"));
    var customMeta = make("span", "dm-roll-section__meta", "0 tables");
    customHead.appendChild(customMeta);
    var newTableButton = make("button", "button button--tiny", "New table");
    newTableButton.type = "button";
    customHead.appendChild(newTableButton);
    customSection.appendChild(customHead);
    customSection.appendChild(make("p", "dm-roll-hint",
      "Build your own tables here. Only tables you create can be deleted."));

    var customResult = make("section", "roll-result dm-roll-result");
    customResult.hidden = true;
    customResult.setAttribute("aria-live", "polite");
    customSection.appendChild(customResult);

    var customList = make("div", "dm-custom-tables");
    var customEmpty = make("p", "empty-state", "No custom tables yet. Add one for loot, rumors, or anything else.");
    customSection.appendChild(customEmpty);
    customSection.appendChild(customList);

    var form = make("form", "dm-table-form");
    form.hidden = true;
    var formFields = make("div", "dm-table-form__grid");
    var nameField = make("label", "field");
    nameField.appendChild(make("span", "field__label", "Table name"));
    var nameInput = make("input", "input");
    nameInput.type = "text";
    nameInput.maxLength = 80;
    nameInput.placeholder = "Ruined mall loot";
    nameField.appendChild(nameInput);
    formFields.appendChild(nameField);
    var dieField = make("label", "field");
    dieField.appendChild(make("span", "field__label", "Die"));
    var dieSelect = make("select", "input");
    DM_DIE_OPTIONS.forEach(function (die) {
      var option = make("option", "", die);
      option.value = die;
      dieSelect.appendChild(option);
    });
    dieSelect.value = "2d6";
    dieField.appendChild(dieSelect);
    formFields.appendChild(dieField);
    form.appendChild(formFields);

    var rowsHead = make("div", "dm-table-form__rows-head");
    rowsHead.appendChild(make("span", "", "Roll"));
    rowsHead.appendChild(make("span", "", "Result"));
    form.appendChild(rowsHead);
    var rowsHost = make("div", "dm-table-rows");
    form.appendChild(rowsHost);

    function addTableRow(values) {
      values = values || {};
      var row = make("div", "dm-table-row");
      var rangeInput = make("input", "input dm-table-row__range");
      rangeInput.type = "text";
      rangeInput.maxLength = 12;
      rangeInput.placeholder = "2-6";
      rangeInput.value = values.range || "";
      rangeInput.setAttribute("aria-label", "Roll range");
      var textInput = make("input", "input dm-table-row__text");
      textInput.type = "text";
      textInput.maxLength = 200;
      textInput.placeholder = "Result";
      textInput.value = values.text || "";
      textInput.setAttribute("aria-label", "Result");
      var remove = make("button", "dm-table-row__remove", "×");
      remove.type = "button";
      remove.setAttribute("aria-label", "Remove row");
      remove.addEventListener("click", function () {
        row.remove();
        if (!rowsHost.querySelector(".dm-table-row")) addTableRow();
      });
      row.appendChild(rangeInput);
      row.appendChild(textInput);
      row.appendChild(remove);
      rowsHost.appendChild(row);
      return row;
    }
    addTableRow();
    addTableRow();

    var addRowButton = make("button", "button button--tiny button--ghost", "+ Add row");
    addRowButton.type = "button";
    addRowButton.addEventListener("click", function () {
      var row = addTableRow();
      var input = row.querySelector(".dm-table-row__range");
      if (input) input.focus();
    });
    form.appendChild(addRowButton);
    form.appendChild(make("p", "dm-table-form__hint",
      "Ranges look like 2, 3-5, or 6+. Rows that are completely blank are ignored."));

    var formStatus = make("p", "dm-table-form__status");
    formStatus.setAttribute("role", "status");
    formStatus.setAttribute("aria-live", "polite");
    form.appendChild(formStatus);

    var formActions = make("div", "dm-table-form__actions");
    var saveTableButton = make("button", "button button--tiny", "Save table");
    saveTableButton.type = "submit";
    var cancelTableButton = make("button", "button button--tiny button--ghost", "Cancel");
    cancelTableButton.type = "button";
    formActions.appendChild(saveTableButton);
    formActions.appendChild(cancelTableButton);
    form.appendChild(formActions);
    customSection.appendChild(form);
    panel.appendChild(customSection);

    var customStatus = make("p", "dm-table-form__status dm-custom-status");
    customStatus.setAttribute("role", "status");
    customStatus.setAttribute("aria-live", "polite");
    customSection.insertBefore(customStatus, customList);

    function setFormStatus(message, kind) {
      formStatus.textContent = message;
      formStatus.dataset.kind = kind || "";
    }

    function resetForm() {
      nameInput.value = "";
      dieSelect.value = "2d6";
      rowsHost.replaceChildren();
      addTableRow();
      addTableRow();
      setFormStatus("", "");
    }

    function hideForm() {
      form.hidden = true;
      newTableButton.textContent = "New table";
      resetForm();
    }

    function showForm() {
      form.hidden = false;
      newTableButton.textContent = "Cancel";
      customStatus.textContent = "";
      customStatus.dataset.kind = "";
      form.scrollIntoView({ block: "nearest" });
      nameInput.focus();
    }

    newTableButton.addEventListener("click", function () {
      if (form.hidden) showForm();
      else hideForm();
    });
    cancelTableButton.addEventListener("click", hideForm);

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var label = nameInput.value.replace(/\s+/g, " ").trim();
      if (!label) {
        setFormStatus("Give the table a name first.", "error");
        nameInput.focus();
        return;
      }
      var duplicate = customTables.some(function (candidate) {
        return candidate.label.toLowerCase() === label.toLowerCase();
      });
      if (duplicate) {
        setFormStatus("You already have a table called “" + label + "”.", "error");
        nameInput.focus();
        return;
      }
      var rows = [];
      var problem = "";
      rowsHost.querySelectorAll(".dm-table-row").forEach(function (row) {
        if (problem) return;
        var rangeValue = row.querySelector(".dm-table-row__range").value.trim();
        var textValue = row.querySelector(".dm-table-row__text").value.trim();
        if (!rangeValue && !textValue) return;
        if (!rangeValue || !textValue) {
          problem = "Every row needs both a roll range and a result.";
          return;
        }
        var range = dmNormalizeRange(rangeValue);
        if (!range) {
          problem = "“" + rangeValue + "” is not a valid range. Try 2, 3-5, or 6+.";
          return;
        }
        rows.push({ range: range, text: textValue.slice(0, 200) });
      });
      if (!problem && !rows.length) {
        problem = "Add at least one row before saving the table.";
      }
      if (problem) {
        setFormStatus(problem, "error");
        return;
      }
      customTables.push({
        id: dmNewTableId(),
        label: label.slice(0, 80),
        die: dieSelect.value,
        rows: rows
      });
      renderCustomTables();
      hideForm();
      customStatus.textContent = "Added “" + label + "”.";
      customStatus.dataset.kind = "ok";
      notify();
    });

    function renderCustomTables() {
      customList.replaceChildren();
      customEmpty.hidden = customTables.length > 0;
      customMeta.textContent = customTables.length + (customTables.length === 1 ? " table" : " tables");
      customTables.forEach(function (custom) {
        var card = make("article", "dm-custom-table");
        var cardHead = make("div", "dm-custom-table__head");
        cardHead.appendChild(make("span", "dm-custom-table__name", custom.label));
        cardHead.appendChild(make("span", "chip",
          custom.die + " · " + custom.rows.length + " rows"));
        var rollButton = make("button", "button button--tiny", "Roll");
        rollButton.type = "button";
        rollButton.addEventListener("click", function () { rollCustom(custom); });
        var deleteButton = make("button",
          "button button--tiny button--ghost dm-custom-table__delete", "Delete");
        deleteButton.type = "button";
        deleteButton.addEventListener("click", function () { deleteCustom(custom); });
        cardHead.appendChild(rollButton);
        cardHead.appendChild(deleteButton);
        card.appendChild(cardHead);

        var rowsDetails = make("details",
          "source-details table-details dm-custom-table__rows");
        rowsDetails.appendChild(make("summary", "", "View table"));
        rowsDetails.appendChild(renderTable({
          header: [custom.die, "Result"],
          rows: custom.rows.map(function (row) { return [row.range, row.text]; }),
          page: 0
        }));
        card.appendChild(rowsDetails);
        customList.appendChild(card);
      });
    }

    function rollCustom(custom) {
      var rolled = dmRollDie(custom.die);
      var row = dmObjectRow(custom.rows, rolled.total);
      if (!row) {
        dmResult(customResult, "error", "No row on that roll", rolled.display,
          "Rolled " + rolled.total + ", which “" + custom.label + "” does not cover.",
          null, custom.label);
        return;
      }
      dmResult(customResult, "table", row.text, rolled.display,
        "From “" + custom.label + "”.", null, custom.label);
      addHistory({ roll: rolled.display, title: row.text });
    }

    function deleteCustom(custom) {
      if (!window.confirm("Delete the table “" + custom.label + "”? This cannot be undone.")) {
        return;
      }
      customTables = customTables.filter(function (candidate) {
        return candidate.id !== custom.id;
      });
      customResult.hidden = true;
      renderCustomTables();
      customStatus.textContent = "Deleted “" + custom.label + "”.";
      customStatus.dataset.kind = "ok";
      notify();
    }

    /* Recent rolls */
    var historySection = make("section", "dm-roll-section dm-roll-section--history");
    var historyHead = make("div", "dm-roll-section__head");
    historyHead.appendChild(make("h3", "", "Recent rolls"));
    var clearHistory = make("button", "button button--tiny button--ghost", "Clear");
    clearHistory.type = "button";
    historyHead.appendChild(clearHistory);
    historySection.appendChild(historyHead);
    var historyEmpty = make("p", "empty-state", "Nothing rolled yet.");
    var historyList = make("ol", "roll-history");
    historySection.appendChild(historyEmpty);
    historySection.appendChild(historyList);
    panel.appendChild(historySection);

    function renderHistory() {
      historyList.replaceChildren();
      state.history.forEach(function (entry) {
        var item = make("li", "roll-history__item");
        item.appendChild(make("span", "chip", entry.roll));
        item.appendChild(make("span", "", entry.title));
        historyList.appendChild(item);
      });
      historyEmpty.hidden = state.history.length > 0;
    }

    function addHistory(entry) {
      if (!entry || (!entry.roll && !entry.title)) return;
      state.history.unshift({ roll: String(entry.roll || ""), title: String(entry.title || "") });
      state.history = state.history.slice(0, 8);
      renderHistory();
      notify();
    }

    clearHistory.addEventListener("click", function () {
      state.history = [];
      renderHistory();
      notify();
    });

    /* Odds reference */
    var neverChapter = (BOOK.chapters || []).find(function (chapter) {
      return chapter.id === "never-tell-me-the-odds";
    });
    var neverTable = neverChapter && neverChapter.blocks.find(function (block) {
      return block.type === "table";
    });
    if (neverTable) {
      var odds = make("details", "source-details table-details dm-odds");
      odds.appendChild(make("summary", "", "Never Tell Me the Odds · probability reference"));
      odds.appendChild(make("p", "section-note",
        "Percent chance of rolling at least the listed number of successes on 1–6 d6s."));
      odds.appendChild(renderTable(neverTable));
      panel.appendChild(odds);
    }

    document.addEventListener("keydown", function (event) {
      if (event.key.toLowerCase() !== "r") return;
      if (event.defaultPrevented) return;
      var target = event.target;
      if (target && target.closest && target.closest(
        "input,textarea,select,[contenteditable],.dm-window,.dm-table-form")) {
        return;
      }
      rollEncounter();
    });

    function getState() {
      return {
        table: state.table,
        allTable: state.allTable,
        history: state.history.slice(),
        tables: customTables.map(function (custom) {
          return {
            id: custom.id,
            label: custom.label,
            die: custom.die,
            rows: custom.rows.map(function (row) {
              return { range: row.range, text: row.text };
            })
          };
        })
      };
    }

    function setState(data) {
      if (!data || typeof data !== "object") return;
      if (encounterSelect) {
        var nextTable = panels.find(function (candidate) {
          return candidate.label === data.table;
        });
        if (nextTable) {
          table = nextTable;
          encounterSelect.value = table.label;
          state.table = table.label;
          showEncounterTable();
        }
      }
      if (Array.isArray(data.history)) {
        state.history = data.history.filter(function (entry) {
          return entry && typeof entry === "object" && (entry.roll || entry.title);
        }).slice(0, 8).map(function (entry) {
          return { roll: String(entry.roll || ""), title: String(entry.title || "") };
        });
        renderHistory();
      }
      if (allSelect && data.allTable !== undefined && data.allTable !== null && data.allTable !== "") {
        var raw = String(data.allTable);
        var match = raw.match(/^b(\d+)$/);
        var index = match ? Number(match[1]) : Number(raw);
        if (!Number.isNaN(index) && builtinTables[index]) {
          allSelect.value = String(index);
          state.allTable = "b" + index;
          showAllTable();
        }
      }
      customTables = dmSanitizeCustomTables(data.tables);
      renderCustomTables();
    }

    if (table) state.table = table.label;
    if (allSelect) {
      showAllTable();
      state.allTable = "b" + allSelect.value;
    }
    if (table) showEncounterTable();
    renderCustomTables();
    renderHistory();

    return {
      panel: panel,
      getState: getState,
      setState: setState
    };
  }

  function initDmScreen() {
    body.classList.add("dm-dashboard");

    var rules = null;
    function updateRuleCount(count) {
      if (!rules) return;
      rules.closeAll.hidden = count === 0;
      rules.closeAll.textContent = count
        ? "Close all (" + count + ")"
        : "Close all";
    }
    var windows = dmRuleWindows(updateRuleCount);
    rules = dmBuildRulesPanel(function (entry, anchor) {
      windows.open(entry, anchor);
    });
    rules.closeAll.addEventListener("click", function () {
      windows.closeAll();
    });
    dmBindRuleTooltips(rules.lookup);

    var dmToolbar = make("div", "dm-toolbar");
    var dmToolbarTitle = make("div", "dm-toolbar__title");
    dmToolbarTitle.appendChild(make("span", "dm-toolbar__kicker", "At the table"));
    dmToolbarTitle.appendChild(make("strong", "dm-toolbar__name", "DM screen"));
    dmToolbar.appendChild(dmToolbarTitle);

    var printButton = make("button", "button button--ghost", "Print screen");
    printButton.type = "button";
    printButton.addEventListener("click", function () { window.print(); });
    var saveButton = make("button", "button", "Save JSON");
    saveButton.type = "button";
    var importLabel = make("label", "button button--ghost", "Load JSON");
    var importInput = make("input");
    importInput.type = "file";
    importInput.accept = "application/json,.json";
    importInput.hidden = true;
    importInput.setAttribute("aria-label", "Load DM screen JSON");
    importLabel.appendChild(importInput);
    var status = make("p", "save-status dm-save-status");
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    status.textContent = "Autosaves locally. Save JSON to export, or Load JSON to import.";

    var lanPanel = make("div", "dm-lan");
    var lanLabel = make("span", "dm-lan__label", "LAN");
    var lanUrl = make("span", "dm-lan__url");
    var copyLan = make("button", "button button--tiny button--ghost", "Copy");
    copyLan.type = "button";
    var lanHost = window.location.hostname;
    var localOnly = lanHost === "localhost" || lanHost === "127.0.0.1" || lanHost === "::1";
    if (!(window.location.protocol === "file:" || localOnly)) {
      lanLabel.textContent = "Share";
    }
    if (window.location.protocol === "file:" || localOnly) {
      lanUrl.textContent = "use serve-lan.py";
      lanUrl.title = "Start the LAN server with python3 serve-lan.py, then open the printed Wi-Fi URL on another device.";
      copyLan.hidden = true;
    } else {
      lanUrl.textContent = window.location.host;
      lanUrl.title = window.location.origin + "/dm-screen.html";
    }
    copyLan.addEventListener("click", function () {
      var address = window.location.origin + "/dm-screen.html";
      function copied() {
        setStatus("LAN link copied: " + address, "ok");
      }
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(address).then(copied).catch(function () {});
      } else {
        var helper = make("textarea");
        helper.value = address;
        helper.style.position = "fixed";
        helper.style.opacity = "0";
        document.body.appendChild(helper);
        helper.select();
        try {
          document.execCommand("copy");
          copied();
        } catch (error) {
          setStatus("Copy failed. Open " + address, "error");
        }
        helper.remove();
      }
    });
    lanPanel.appendChild(lanLabel);
    lanPanel.appendChild(lanUrl);
    lanPanel.appendChild(copyLan);

    var actions = make("div", "dm-actions");
    actions.appendChild(saveButton);
    actions.appendChild(importLabel);
    actions.appendChild(printButton);
    actions.appendChild(lanPanel);
    actions.appendChild(status);
    dmToolbar.appendChild(actions);
    chapterEl.appendChild(dmToolbar);

    var roller = createDmRoller({ onChange: scheduleSave });

    var notesPanel = make("section", "dm-panel dm-panel--notes");
    notesPanel.id = "dm-notes";
    var notesHead = make("div", "dm-panel__head");
    notesHead.appendChild(make("h2", "", "Session notes"));
    notesHead.appendChild(make("span", "chip", "included in JSON"));
    notesPanel.appendChild(notesHead);
    var notesField = make("textarea", "input dm-notes-field");
    notesField.rows = 10;
    notesField.placeholder = "Debts, promises, NPC names, clues, and what the crew broke this session…";
    notesField.setAttribute("aria-label", "Session notes");
    notesPanel.appendChild(notesField);

    var grid = make("div", "dm-screen-grid");
    grid.appendChild(rules.panel);
    grid.appendChild(roller.panel);
    grid.appendChild(notesPanel);
    chapterEl.appendChild(grid);

    function collectDm() {
      return {
        version: 1,
        savedAt: new Date().toISOString(),
        notes: notesField.value,
        encounter: roller.getState()
      };
    }

    function applyDm(data) {
      if (!data || typeof data !== "object") return false;
      var hasNotes = typeof data.notes === "string";
      var hasEncounter = data.encounter && typeof data.encounter === "object";
      if (!hasNotes && !hasEncounter) return false;
      notesField.value = hasNotes ? data.notes : "";
      if (hasEncounter) roller.setState(data.encounter);
      return true;
    }

    function setStatus(message, kind) {
      status.textContent = message;
      status.dataset.kind = kind || "";
    }

    var saveTimer = null;
    function scheduleSave() {
      window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(saveLocal, 500);
    }

    function saveLocal() {
      window.clearTimeout(saveTimer);
      try {
        window.localStorage.setItem(DM_KEY, JSON.stringify(collectDm()));
        setStatus("Saved locally at " + new Date().toLocaleTimeString() + ".", "ok");
      } catch (error) {
        setStatus("Could not save locally: " + error.message, "error");
      }
    }

    notesField.addEventListener("input", scheduleSave);
    window.addEventListener("beforeunload", saveLocal);

    saveButton.addEventListener("click", function () {
      saveLocal();
      var data = collectDm();
      var blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      var url = URL.createObjectURL(blob);
      var anchor = make("a");
      anchor.href = url;
      anchor.download = "blackout-dm-screen-" + data.savedAt.slice(0, 10) + ".json";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setStatus("Saved " + anchor.download + ".", "ok");
    });

    importInput.addEventListener("change", function () {
      var file = importInput.files && importInput.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.addEventListener("load", function () {
        try {
          var data = JSON.parse(reader.result);
          if (!applyDm(data)) throw new Error("The file did not contain DM screen data.");
          saveLocal();
          setStatus("Loaded " + file.name + ".", "ok");
        } catch (error) {
          setStatus("Load failed: " + error.message, "error");
        }
      });
      reader.readAsText(file);
      importInput.value = "";
    });

    var stored = null;
    try {
      stored = JSON.parse(window.localStorage.getItem(DM_KEY) || "null");
    } catch (error) {
      stored = null;
    }
    if (stored && applyDm(stored)) {
      setStatus("Loaded your local DM screen.", "ok");
    }

    document.title = "DM screen — Welcome to the Blackout";
  }


  /* ---------- Boot ---------- */

  function init() {
    initShell();
    switch (PAGE) {
      case "rules":
        initRules();
        break;
      case "archetypes":
        initArchetypes();
        break;
      case "archetype":
        initArchetypePage();
        break;
      case "bestiary":
        if (new URLSearchParams(window.location.search).get("creature")) {
          initBestiaryEntry();
        } else {
          initBestiaryIndex();
        }
        break;
      case "bestiary-entry":
        initBestiaryEntry();
        break;
      case "character-sheet":
        initCharacterSheet();
        break;
      case "hex-map":
        initHexMapInfinite();
        break;
      case "dm-screen":
        initDmScreen();
        break;
      case "encounters":
        window.location.replace(link("dm-screen.html#dm-encounters"));
        break;
      default:
        break;
    }
    if (chapterEl) {
      // Glossary links belong in prose, not in the interactive tool surfaces.
      var annotatedPages = {
        home: true,
        rules: true,
        archetypes: true,
        archetype: true,
        bestiary: true,
        "bestiary-entry": true
      };
      if (annotatedPages[PAGE]) annotateGlossary(chapterEl);
      fitPageTitle();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
