/* Welcome to the Blackout — structured character creation rules.
 *
 * Builds window.BLACKOUT_RULES from window.BOOK so the sheet, wizard, and
 * future tools share one rules model. Load after data/book.js and before
 * site.js on pages that need it.
 */
(function () {
  "use strict";

  var BOOK = window.BOOK;
  if (!BOOK || !Array.isArray(BOOK.chapters)) return;

  var chapterById = {};
  BOOK.chapters.forEach(function (chapter) {
    chapterById[chapter.id] = chapter;
  });

  function slugify(value) {
    return String(value || "")
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  function displayTitle(value) {
    var text = String(value || "").trim();
    if (!text) return "";
    if (text !== text.toUpperCase()) return text;
    return text.toLowerCase().replace(/(^|[\s\-–—/])([a-z])/g, function (match, prefix, letter) {
      return prefix + letter.toUpperCase();
    });
  }

  function cleanText(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  function firstSentence(text) {
    var value = cleanText(text);
    if (!value) return "";
    var match = value.match(/^(.+?[.!?])(?:\s|$)/);
    var summary = match ? match[1] : value;
    if (summary.length > 240) {
      summary = summary.slice(0, 237).replace(/\s+\S*$/, "") + "…";
    }
    return summary;
  }

  function normalizeKey(value) {
    return slugify(value);
  }

  function unique(values) {
    var seen = {};
    return values.filter(function (value) {
      if (!value || seen[value]) return false;
      seen[value] = true;
      return true;
    });
  }

  var ABILITY_RE = /^(.+?)\s*[-\u2013]\s*((?:Active|Passive|Downtime|\*\/)[^:]{0,60}):\s*([\s\S]*)$/;
  var EMBEDDED_ABILITY_RE = /^(.*?)\s+([A-Z][A-Z0-9 ’'&/()\-]{2,}?)\s*[-\u2013]\s*((?:Active|Passive|Downtime|\*\/)[^:]{0,60}):\s*$/;
  var SKILL_TYPE_FIRST_RE = /^(Major Action|Minor Action|Passive|Downtime Activity|Active|Reaction|Any Action)\s*[-\u2013]\s*([^:]{1,70}):\s*([\s\S]*)$/;
  var SKILL_NAME_FIRST_RE = /^([^:]{1,70}?)\s*[-\u2013]\s*(Major Action|Minor Action|Passive|Downtime Activity|Active|Reaction|Any Action)\s*:\s*([\s\S]*)$/;
  var ABILITY_NAME_RE = /^[A-Z0-9][A-Z0-9 ’'&/()\-]{2,}$/;

  function parseAbilityHeading(text) {
    var match = ABILITY_RE.exec(cleanText(text));
    if (!match) return null;
    var name = cleanText(match[1]);
    if (!ABILITY_NAME_RE.test(name)) return null;
    return { name: name, type: cleanText(match[2]), text: cleanText(match[3]) };
  }

  function cleanAbilityName(value) {
    return cleanText(value).replace(/\s*\[[^\]]+\]\s*$/, "");
  }

  function parseSkillHeading(text) {
    var value = cleanText(text);
    var match = SKILL_TYPE_FIRST_RE.exec(value);
    if (match) {
      return {
        name: cleanAbilityName(match[2]),
        type: cleanText(match[1]),
        text: cleanText(match[3])
      };
    }
    match = SKILL_NAME_FIRST_RE.exec(value);
    if (match) {
      return {
        name: cleanAbilityName(match[1]),
        type: cleanText(match[2]),
        text: cleanText(match[3])
      };
    }
    return null;
  }

  function splitEmbeddedAbility(text) {
    var match = EMBEDDED_ABILITY_RE.exec(cleanText(text));
    if (!match || !cleanText(match[1])) return null;
    return {
      before: cleanText(match[1]),
      name: cleanText(match[2]),
      type: cleanText(match[3]),
      text: ""
    };
  }

  function abilityKind(type) {
    var value = String(type || "").toLowerCase();
    if (value.indexOf("passive") !== -1) return "passive";
    if (value.indexOf("downtime") !== -1) return "downtime";
    if (value.indexOf("active") !== -1 ||
        value.indexOf("major action") !== -1 ||
        value.indexOf("minor action") !== -1 ||
        value.indexOf("reaction") !== -1 ||
        value.indexOf("any action") !== -1 ||
        value.indexOf("*/") === 0) {
      return "active";
    }
    return "other";
  }

  function abilityActivation(type) {
    var value = cleanText(type);
    var match = value.match(/(\d+\s*\/\s*[RD]|\*\/\s*[A-Za-z]+)/);
    var frequency = match ? match[1] : "";
    var labels = {
      "1/R": "Once per Rest",
      "1/D": "Once per Downtime",
      "*/D": "Key Stat times per Downtime",
      "*/Downtime": "Key Stat times per Downtime"
    };
    return {
      mode: abilityKind(value),
      frequency: frequency,
      label: labels[frequency.replace(/\s+/g, "")] || value
    };
  }

  function parseOptionLine(text, uppercaseOnly) {
    var pattern = uppercaseOnly
      ? /^([A-Z][A-Z0-9 ’'&/()\-]{2,}):\s*(.+)$/
      : /^([A-Z][A-Za-z0-9 ’'/-]{1,40}):\s*(.+)$/;
    var match = pattern.exec(cleanText(text));
    if (!match) return null;
    return {
      name: cleanText(match[1]),
      text: cleanText(match[2])
    };
  }

  function finalizeAbility(raw, meta) {
    var parts = raw.parts;
    var description = "";
    var descriptionIndex = -1;
    parts.forEach(function (part, index) {
      if (descriptionIndex === -1 && part.type === "p" && part.text) {
        description = part.text;
        descriptionIndex = index;
      }
    });
    if (!description && parts.length) {
      description = parts[0].text;
      descriptionIndex = 0;
    }

    var details = [];
    var options = [];
    parts.forEach(function (part, index) {
      if (index === descriptionIndex) return;
      var option = null;
      if (raw.name === "STYLISH") option = parseOptionLine(part.text, false);
      if (raw.name === "MUTATIONS") option = parseOptionLine(part.text, true);
      if (option) options.push(option);
      else details.push({ type: part.type, text: part.text });
    });

    var id = meta.prefix + "/" + slugify(raw.name);
    var ability = {
      id: id,
      name: raw.name,
      displayName: displayTitle(raw.name),
      type: raw.type || "Ability",
      kind: abilityKind(raw.type),
      activation: abilityActivation(raw.type),
      summary: firstSentence(description),
      description: description,
      details: details,
      options: options.map(function (option) {
        return {
          id: id + "/" + slugify(option.name),
          name: option.name,
          displayName: displayTitle(option.name),
          text: option.text
        };
      }),
      optionMode: raw.name === "STYLISH" ? "one" : (raw.name === "MUTATIONS" ? "reference" : "none"),
      chooseAtCreation: raw.name === "STYLISH",
      source: meta.source,
      category: meta.category,
      parentId: meta.parentId || ""
    };
    ability.fullText = [ability.description].concat(
      ability.details.map(function (detail) { return detail.text; })
    ).filter(Boolean).join(" ");
    return ability;
  }

  function parseAbilityBlocks(blocks, headingParser, meta, allowEmbedded) {
    var abilities = [];
    var unclaimed = [];
    var current = null;

    function start(heading) {
      current = {
        name: heading.name,
        type: heading.type,
        parts: heading.text ? [{ type: "p", text: heading.text }] : []
      };
      abilities.push(current);
    }

    blocks.forEach(function (block) {
      if (block.type !== "h" && block.type !== "p" && block.type !== "li") return;
      var text = cleanText(block.text);
      if (!text) return;
      if (block.type === "h") {
        var heading = headingParser(text);
        if (heading) start(heading);
        else current = null;
        return;
      }

      var direct = headingParser(text);
      if (direct) {
        start(direct);
        return;
      }

      if (allowEmbedded) {
        var embedded = splitEmbeddedAbility(text);
        if (embedded) {
          if (current) current.parts.push({ type: block.type, text: embedded.before });
          start(embedded);
          return;
        }
      }

      if (current) current.parts.push({ type: block.type, text: text });
      else unclaimed.push(text);
    });

    return {
      abilities: abilities.map(function (raw) {
        return finalizeAbility(raw, meta);
      }),
      unclaimed: unclaimed
    };
  }

  function groupChapters(groupId) {
    var group = (BOOK.groups || []).find(function (candidate) {
      return candidate.id === groupId;
    });
    return (group ? group.chapters : []).map(function (id) {
      return chapterById[id];
    }).filter(function (chapter) {
      return chapter && chapter.id !== groupId;
    });
  }

  function firstParagraph(chapter) {
    var block = (chapter && chapter.blocks ? chapter.blocks : []).find(function (candidate) {
      return candidate.type === "p" && candidate.text;
    });
    return block ? cleanText(block.text) : "";
  }

  function chapterText(chapter) {
    return (chapter && chapter.blocks ? chapter.blocks : []).map(function (block) {
      return block.text || "";
    }).filter(Boolean).join(" ");
  }

  function sourceFor(chapter, kind) {
    return {
      kind: kind,
      id: chapter.id,
      name: chapter.title,
      page: chapter.page,
      pageEnd: chapter.pageEnd || chapter.page
    };
  }

  function isTrainingLine(text) {
    return /rank of Training|Trained in|trained in/i.test(text);
  }

  function isGearLine(text) {
    return /start with|starting|loadout|headgear|firebomb|body armor|makeshift bow|quiver|inventory|recorder|padded|impact|concealed|armor may|\bmag\b/i.test(text);
  }

  function parseTraining(text) {
    var value = cleanText(text);
    var training = { ranks: 0, flexible: false, skill: "", combatSkill: "", text: value };
    var flexible = value.match(/rank(?:s)? of Training in any (\d+) non-combat skills/i);
    if (flexible) {
      training.ranks = Number(flexible[1]);
      training.flexible = true;
    }
    var specific = value.match(/rank of Training in the (.+?) skill/i);
    if (specific) {
      training.skill = displayTitle(specific[1]);
      training.ranks = Math.max(training.ranks, 1);
    } else if (!training.ranks && /rank of Training/i.test(value)) {
      training.ranks = 1;
    }
    var combat = value.match(/trained in the (.+?) combat skill/i);
    if (combat) training.combatSkill = displayTitle(combat[1]);
    return training;
  }

  function parseRuleFlags(text) {
    var flags = {};
    var match;
    if (/do not choose an Origin/i.test(text)) flags.skipsOrigin = true;
    if (/Light body armor it may be Concealed/i.test(text)) flags.concealedLightArmor = true;
    if (/may start with Headgear|start with Headgear/i.test(text)) flags.headgear = true;
    if (/may start with Heavy body armor/i.test(text)) flags.canStartHeavyArmor = true;
    if (/no BOD restriction for wearing armor/i.test(text)) flags.noArmorBodyRequirement = true;
    if (/built-in Powered Body Armor/i.test(text)) flags.builtInPoweredArmor = true;
    if (/treat all Large weapons as Heavy/i.test(text)) flags.largeWeaponsHeavy = true;
    if (/cannot take Occult Actions/i.test(text)) flags.cannotTakeOccultActions = true;
    if (/immune to the Poisoned condition/i.test(text)) flags.immuneToPoisoned = true;
    if (/cannot become Broken/i.test(text)) flags.cannotBecomeBroken = true;
    if (/cannot hold items or wield weapons/i.test(text)) flags.cannotWieldWeapons = true;
    if (/replace Training in one combat skill.*?with Archery/i.test(text)) flags.replaceCombatTraining = "Archery";
    if (/built-in Super-Heated Item Thrower/i.test(text)) flags.builtInWeapon = "S.H.I.T.";
    if (/additional relevant Mag/i.test(text)) flags.extraMag = 1;
    if (/loot roll, add 1|add 1 to the roll/i.test(text)) flags.lootBonus = 1;

    match = text.match(/body armor may have Impact (\d+)/i);
    if (match) flags.armorImpact = Number(match[1]);
    match = text.match(/body armor may have Padded (\d+)/i);
    if (match) flags.armorPadded = Number(match[1]);
    match = text.match(/natural Armor of (\d+)/i);
    if (match) flags.naturalArmor = Number(match[1]);
    match = text.match(/have \+(\d+) Armor/i);
    if (match) flags.bonusArmor = Number(match[1]);
    match = text.match(/(\d+) extra Inventory slots/i);
    if (match) flags.extraInventory = Number(match[1]);
    match = text.match(/Stress Threshold is increased by (\d+)/i);
    if (match) flags.stressThresholdBonus = Number(match[1]);
    match = text.match(/trained in the (.+?) combat skill/i);
    if (match) flags.combatTraining = [displayTitle(match[1])];
    match = text.match(/replace (\d+) Small Weapon and (\d+) Mag.*?Makeshift Bow/i);
    if (match) {
      flags.loadoutSwap = {
        smallWeapons: Number(match[1]),
        mags: Number(match[2]),
        add: "Makeshift Bow and full Quiver"
      };
    }
    if (/cannot benefit from armor|cannot benefit from wearing armor|can never benefit from wearing armor/i.test(text)) {
      flags.cannotWearArmor = true;
    }
    return flags;
  }

  function buildCreationEntry(chapter, category) {
    var source = sourceFor(chapter, category);
    var parsed = parseAbilityBlocks(chapter.blocks, parseAbilityHeading, {
      prefix: chapter.id,
      source: source,
      category: category,
      parentId: chapter.id
    }, false);
    var summary = firstParagraph(chapter);
    var fullText = chapterText(chapter);
    var trainingText = parsed.unclaimed.find(isTrainingLine) || "";
    if (!trainingText) {
      var trainingMatch = fullText.match(/[^.]*(?:rank of Training|Trained in)[^.]*\./i);
      if (trainingMatch) trainingText = trainingMatch[0];
    }
    var training = parseTraining(trainingText);
    var flags = parseRuleFlags(fullText);

    var gear = parsed.unclaimed.filter(function (text) {
      return text !== summary && isGearLine(text);
    });
    function gearMentions(pattern) {
      return gear.some(function (line) {
        return pattern.test(line);
      });
    }
    var gearFlagLines = [];
    if (flags.headgear && !gearMentions(/headgear/i)) gearFlagLines.push("Headgear");
    if (flags.concealedLightArmor && !gearMentions(/concealed/i)) {
      gearFlagLines.push("Light body armor may be Concealed");
    }
    if (flags.armorImpact && !gearMentions(/impact/i)) {
      gearFlagLines.push("Body armor may have Impact " + flags.armorImpact);
    }
    if (flags.armorPadded && !gearMentions(/padded/i)) {
      gearFlagLines.push("Body armor may have Padded " + flags.armorPadded);
    }
    if (flags.canStartHeavyArmor && !gearMentions(/heavy body armor/i)) {
      gearFlagLines.push("May start with Heavy body armor at BOD 2");
    }
    if (flags.builtInPoweredArmor) gearFlagLines.push("Built-in Powered Body Armor (Heavy; no penalties)");
    if (flags.naturalArmor) gearFlagLines.push("Natural carapace (Armor " + flags.naturalArmor + ")");
    if (flags.extraMag) gearFlagLines.push("+1 relevant Mag");
    if (flags.extraInventory) gearFlagLines.push("+" + flags.extraInventory + " Inventory slots");
    if (flags.loadoutSwap && !gearMentions(/makeshift bow/i)) {
      gearFlagLines.push("May swap a Small weapon and a Mag for a Makeshift Bow and full Quiver");
    }
    gear = unique(gear.concat(gearFlagLines));

    var traits = parsed.unclaimed.filter(function (text) {
      return text !== summary && !isTrainingLine(text) && !isGearLine(text);
    });

    return {
      id: chapter.id,
      key: slugify(chapter.title),
      name: chapter.title,
      displayName: displayTitle(chapter.title),
      category: category,
      page: chapter.page,
      pageEnd: chapter.pageEnd || chapter.page,
      summary: summary,
      description: summary,
      abilities: parsed.abilities,
      traits: unique(traits),
      gear: gear,
      training: training,
      rules: flags,
      source: source
    };
  }

  var mutations = groupChapters("mutations-and-more").map(function (chapter) {
    return buildCreationEntry(chapter, "mutation");
  });
  var origins = groupChapters("origins").map(function (chapter) {
    return buildCreationEntry(chapter, "origin");
  });

  var ARCHETYPE_COMBAT = {
    merc: {
      mode: "choice",
      count: 2,
      pool: ["Melee (Small)", "Melee (Large)", "Guns (Small)", "Guns (Large)", "Archery"],
      summary: "Choose any 2 combat skills."
    },
    brute: {
      mode: "choice",
      count: 2,
      pool: ["Melee (Small)", "Melee (Large)", "Guns (Small)", "Guns (Large)", "Archery"],
      summary: "Choose any 2 combat skills."
    },
    ranger: {
      mode: "fixed",
      skills: ["Guns (Large)", "Guns (Small)"],
      summary: "Guns (Large) and Guns (Small)."
    },
    agent: {
      mode: "fixed",
      skills: ["Guns (Small)", "Melee (Small)"],
      summary: "Guns (Small) and Melee (Small)."
    }
  };

  function archetypeTrainingRanks(training) {
    var match = String(training || "").match(/distribute (\d+) ranks?/i);
    if (match) return Number(match[1]);
    if (/rank of Training in one non-combat/i.test(training || "")) return 1;
    return 0;
  }

  function buildArchetype(archetype) {
    var chapter = chapterById[archetype.id];
    var source = {
      kind: "archetype",
      id: archetype.id,
      name: archetype.name,
      page: archetype.page,
      pageEnd: archetype.pageEnd
    };
    var abilities = (archetype.abilities || []).map(function (ability) {
      var id = archetype.id + "/" + (ability.id || slugify(ability.name));
      var copy = {
        id: id,
        name: ability.name,
        displayName: displayTitle(ability.name),
        type: ability.type || "Ability",
        kind: ability.kind || abilityKind(ability.type),
        activation: ability.activation || abilityActivation(ability.type),
        summary: ability.summary || firstSentence(ability.description || ""),
        description: ability.description || ability.summary || "",
        details: ability.details || [],
        options: (ability.options || []).map(function (option) {
          return {
            id: id + "/" + slugify(option.name),
            name: option.name,
            displayName: displayTitle(option.name),
            text: option.text
          };
        }),
        optionMode: ability.name === "STYLISH" ? "one" : "none",
        chooseAtCreation: ability.name === "STYLISH",
        source: source,
        category: "archetype",
        parentId: archetype.id
      };
      copy.fullText = [copy.description].concat(
        copy.details.map(function (detail) { return detail.text; })
      ).filter(Boolean).join(" ");
      return copy;
    });

    return {
      id: archetype.id,
      slug: archetype.slug,
      key: archetype.slug,
      name: archetype.name,
      displayName: displayTitle(archetype.name),
      category: "archetype",
      page: archetype.page,
      pageEnd: archetype.pageEnd,
      tagline: archetype.tagline,
      description: archetype.tagline,
      keyStats: archetype.keyStats || [],
      suggestedArray: archetype.suggestedArray,
      fatigue: archetype.fatigue,
      training: archetype.training,
      nonCombatRanks: archetypeTrainingRanks(archetype.training),
      combatTraining: ARCHETYPE_COMBAT[archetype.slug] || {
        mode: "none",
        count: 0,
        pool: [],
        summary: "No combat training."
      },
      abilities: abilities,
      source: source,
      chapter: chapter
    };
  }

  var archetypes = (BOOK.archetypes || []).map(buildArchetype);

  var COMBAT_SKILLS = [
    { id: "melee-small", name: "Melee (Small)", attribute: "MEL", category: "combat" },
    { id: "melee-large", name: "Melee (Large)", attribute: "MEL", category: "combat" },
    { id: "guns-small", name: "Guns (Small)", attribute: "BLS", category: "combat" },
    { id: "guns-large", name: "Guns (Large)", attribute: "BLS", category: "combat" },
    { id: "archery", name: "Archery", attribute: "BLS", category: "combat" }
  ];

  function buildSkill(chapter) {
    var source = sourceFor(chapter, "skill");
    var parsed = parseAbilityBlocks(chapter.blocks, parseSkillHeading, {
      prefix: chapter.id,
      source: source,
      category: "skill",
      parentId: chapter.id
    }, false);
    var firstLi = (chapter.blocks || []).find(function (block) {
      return block.type === "li" && block.text;
    });
    var description = firstLi
      ? cleanText(firstLi.text).replace(/^[^:]+:\s*/, "")
      : "";
    var name = displayTitle(chapter.title);
    var abilities = parsed.abilities.map(function (ability) {
      ability.skill = name;
      ability.skillId = slugify(name);
      ability.cost = 1;
      return ability;
    });
    return {
      id: chapter.id,
      key: slugify(name),
      name: name,
      displayName: name,
      category: "skill",
      description: description,
      abilities: abilities,
      rankCap: 2,
      source: source
    };
  }

  var skills = groupChapters("skill-descriptions-and-actions").map(buildSkill);
  var nonCombatSkills = skills.map(function (skill) { return skill.name; });
  var combatSkillNames = COMBAT_SKILLS.map(function (skill) { return skill.name; });

  /* ---------- Traits (Renown & Traits part) ---------- */

  var TRAIT_CHAPTER_PREFIX = "traits-list/";
  var TRAIT_ATTRIBUTE_NAMES = {
    bod: "BOD", body: "BOD",
    agl: "AGL", agility: "AGL",
    sol: "SOL", soul: "SOL",
    wit: "WIT", wits: "WIT",
    mel: "MEL", melee: "MEL",
    bls: "BLS", ballistics: "BLS", ballistic: "BLS"
  };
  var TRAIT_ACTION_TYPES = "Major Action|Minor Action|Passive|Downtime Activity|Active|Reaction|Any Action";
  var TRAIT_ABILITY_NAME_FIRST_RE = new RegExp(
    "^([^:]{1,70}?)\\s*[-\\u2013]\\s*((?:" + TRAIT_ACTION_TYPES + ")[^:]{0,40}):\\s*([\\s\\S]*)$", "i");
  var TRAIT_ABILITY_TYPE_FIRST_RE = new RegExp(
    "^((?:" + TRAIT_ACTION_TYPES + ")[^:]{0,40})\\s*[-\\u2013]\\s*([^:]{1,70}):\\s*([\\s\\S]*)$", "i");

  function parseTraitAbility(text) {
    var value = cleanText(text);
    var match = TRAIT_ABILITY_NAME_FIRST_RE.exec(value);
    if (match) {
      return { name: cleanText(match[1]), type: cleanText(match[2]), text: cleanText(match[3]) };
    }
    match = TRAIT_ABILITY_TYPE_FIRST_RE.exec(value);
    if (match) {
      return { name: cleanText(match[2]), type: cleanText(match[1]), text: cleanText(match[3]) };
    }
    return null;
  }

  function traitChapters() {
    var part = (BOOK.parts || []).find(function (candidate) {
      return candidate.id === "renown";
    });
    var chapters = ((part && part.chapters) || []).map(function (id) {
      return chapterById[id];
    }).filter(function (chapter) {
      return chapter && chapter.id.indexOf(TRAIT_CHAPTER_PREFIX) === 0;
    });
    if (chapters.length) return chapters;
    return BOOK.chapters.filter(function (chapter) {
      return chapter.id.indexOf(TRAIT_CHAPTER_PREFIX) === 0;
    });
  }

  function parseTraitPrerequisites(requirements, meta) {
    var text = cleanText(requirements);
    var prerequisites = {
      renown: 0,
      attributes: {},
      training: [],
      requiresRank: null,
      noOtherPaths: /no other paths?/i.test(text)
    };
    var match = text.match(/(\d+)\s*Renown/i);
    if (match) prerequisites.renown = Number(match[1]);

    var attributeRe = /at least\s+(\d+)\s+(BOD|AGL|SOL|WIT|MEL|BLS|Body|Agility|Soul|Wits?|Melee|Ballistics?)/gi;
    while ((match = attributeRe.exec(text))) {
      var key = TRAIT_ATTRIBUTE_NAMES[match[2].toLowerCase()];
      if (key) {
        prerequisites.attributes[key] = Math.max(prerequisites.attributes[key] || 0, Number(match[1]));
      }
    }

    var pathMatch = text.match(/Path of the ([A-Za-z][A-Za-z '\-]*?)\s+Rank\s+(\d+)/i);
    if (pathMatch) {
      prerequisites.requiresRank = {
        baseName: "Path of the " + displayTitle(pathMatch[1].trim()),
        rank: Number(pathMatch[2])
      };
    } else if (meta && Number(meta.rank) > 1) {
      prerequisites.requiresRank = { baseName: meta.baseName, rank: Number(meta.rank) - 1 };
    }

    var trainingText = text.replace(/Path of the [A-Za-z][A-Za-z '\-]*?\s+Rank\s+\d+/gi, "");
    var trainingRe = /([A-Z][A-Za-z]+(?: [A-Z][A-Za-z]+)?)\s+Training/g;
    while ((match = trainingRe.exec(trainingText))) {
      var name = displayTitle(match[1].trim());
      if (!name || name === "Combat" || name === "Skill") continue;
      if (prerequisites.training.indexOf(name) === -1) prerequisites.training.push(name);
    }
    return prerequisites;
  }

  function traitTitle(value) {
    return displayTitle(value)
      .replace(/\b(Of|And|The|A|An)\b/g, function (word) {
        return word.toLowerCase();
      })
      .replace(/^[a-z]/, function (letter) {
        return letter.toUpperCase();
      });
  }

  function buildTraitEntries(chapter) {
    var baseName = traitTitle(chapter.title);
    var chapterHeading = cleanText(chapter.title).toLowerCase();
    var baseKey = slugify(baseName);
    var isPath = /^path of the /i.test(baseName);
    var intro = [];
    var entries = [];
    var current = null;
    var rank = 1;

    function close() {
      if (!current) return;
      entries.push(current);
      current = null;
    }

    (chapter.blocks || []).forEach(function (block) {
      if (block.type !== "h" && block.type !== "p" && block.type !== "li") return;
      var text = cleanText(block.text);
      if (!text) return;

      if (block.type === "h") {
        if (text.toLowerCase() === chapterHeading) return;
        var rankMatch = text.match(/^RANK\s+(\d+)$/i);
        if (rankMatch) {
          close();
          rank = Number(rankMatch[1]);
          return;
        }
        if (/^(Abilities|Occult Actions):?$/i.test(text)) return;
        if (current) current.details.push({ type: "h", text: text });
        else intro.push(text);
        return;
      }

      var requirementsIndex = text.indexOf("Requirements:");
      if (requirementsIndex !== -1) {
        close();
        var before = text.slice(0, requirementsIndex).trim();
        if (before) intro.push(before);
        current = {
          rank: isPath ? rank : entries.length + 1,
          requirements: text.slice(requirementsIndex + "Requirements:".length).trim(),
          descriptionParts: [],
          details: [],
          abilityLines: []
        };
        return;
      }

      if (!current) {
        intro.push(text.replace(/^(Abilities|Occult Actions):\s*/i, ""));
        return;
      }

      var hasAbilityLabel = /^(Abilities|Occult Actions):/i.test(text);
      var abilityText = text.replace(/^(Abilities|Occult Actions):\s*/i, "");
      var ability = parseTraitAbility(abilityText);
      if (ability) {
        current.abilityLines.push(ability);
      } else if (hasAbilityLabel || !current.descriptionParts.length) {
        current.descriptionParts.push(abilityText);
      } else {
        current.details.push({ type: block.type, text: abilityText });
      }
    });
    close();

    var maxRank = entries.reduce(function (max, entry) {
      return Math.max(max, entry.rank);
    }, 1);
    if (!isPath) maxRank = entries.length;
    var repeatable = entries.length === 1 &&
      /can take this Trait multiple times/i.test(chapterText(chapter));
    var source = sourceFor(chapter, "trait");

    return entries.map(function (entry) {
      var suffix = entries.length > 1 ? " · Rank " + entry.rank : "";
      var name = baseName + suffix;
      var id = chapter.id + (entries.length > 1 ? "#rank-" + entry.rank : "");
      var description = unique(intro.concat(entry.descriptionParts)).join(" ");
      var prerequisites = parseTraitPrerequisites(entry.requirements, {
        baseName: baseName,
        rank: entry.rank
      });
      var abilities = entry.abilityLines.map(function (raw) {
        var abilityId = id + "/" + slugify(raw.name);
        var ability = {
          id: abilityId,
          name: raw.name,
          displayName: displayTitle(raw.name),
          type: raw.type || "Ability",
          kind: abilityKind(raw.type),
          activation: abilityActivation(raw.type),
          summary: firstSentence(raw.text),
          description: raw.text,
          details: [],
          options: [],
          optionMode: "none",
          chooseAtCreation: false,
          source: source,
          category: "trait",
          parentId: id,
          trait: name,
          traitId: id
        };
        ability.fullText = ability.description;
        return ability;
      });
      return {
        id: id,
        key: slugify(name),
        name: name,
        displayName: displayTitle(name),
        baseName: baseName,
        baseKey: baseKey,
        category: "trait",
        isPath: isPath,
        rank: entry.rank,
        maxRank: maxRank,
        repeatable: repeatable,
        cost: prerequisites.renown,
        requirements: entry.requirements,
        prerequisites: prerequisites,
        summary: firstSentence(description),
        description: description,
        details: entry.details,
        abilities: abilities,
        fullText: [description].concat(
          entry.details.map(function (detail) { return detail.text; }),
          abilities.map(function (ability) { return ability.fullText; })
        ).filter(Boolean).join(" "),
        source: source,
        page: chapter.page,
        pageEnd: chapter.pageEnd || chapter.page,
        chapter: chapter.id
      };
    });
  }

  var traits = [];
  traitChapters().forEach(function (chapter) {
    traits = traits.concat(buildTraitEntries(chapter));
  });

  function traitPrerequisites(trait) {
    return (trait && trait.prerequisites) || {
      renown: 0,
      attributes: {},
      training: [],
      requiresRank: null,
      noOtherPaths: false
    };
  }

  function hasTraitTraining(name, state) {
    var target = String(name || "").toLowerCase();
    if (!target) return true;
    var combat = (state.combatTraining || []).some(function (value) {
      var lower = String(value).toLowerCase();
      return lower === target || lower.indexOf(target) !== -1;
    });
    if (combat) return true;
    var ranks = state.skills || {};
    return Object.keys(ranks).some(function (skill) {
      return skill.toLowerCase() === target && Number(ranks[skill]) > 0;
    });
  }

  function takenTraits(taken) {
    return (taken || []).map(function (value) {
      if (typeof value === "string") return getTrait(value);
      if (value && value.id) return getTrait(value.id) || getTrait(value.name) || value;
      if (value && value.name) return getTrait(value.name) || value;
      return null;
    }).filter(Boolean);
  }

  function traitAvailability(trait, state) {
    var value = state || {};
    if (!trait) return { ok: false, issues: ["Unknown Trait."], available: 0 };
    var prerequisites = traitPrerequisites(trait);
    var issues = [];
    var renown = Math.max(0, Number(value.renown) || 0);
    if (Number(trait.cost) > renown) {
      issues.push("Requires " + trait.cost + " Renown; " + renown + " available.");
    }
    if (value.traitSpentThisDowntime) {
      issues.push("Only one Trait can be unlocked per Downtime.");
    }
    var taken = takenTraits(value.traitsTaken);
    var alreadyTaken = taken.some(function (takenTrait) {
      return takenTrait.id === trait.id || takenTrait.key === trait.key;
    });
    if (alreadyTaken && !trait.repeatable) issues.push("This Trait is already unlocked.");
    var attributes = value.attributes || {};
    Object.keys(prerequisites.attributes).forEach(function (key) {
      if ((Number(attributes[key]) || 0) < prerequisites.attributes[key]) {
        issues.push("Requires " + key + " " + prerequisites.attributes[key] + ".");
      }
    });
    prerequisites.training.forEach(function (name) {
      if (!hasTraitTraining(name, value)) issues.push("Requires " + name + " Training.");
    });
    if (prerequisites.requiresRank) {
      var baseKey = slugify(prerequisites.requiresRank.baseName);
      var hasRank = taken.some(function (takenTrait) {
        return slugify(takenTrait.baseName || takenTrait.name) === baseKey &&
          Number(takenTrait.rank) >= prerequisites.requiresRank.rank;
      });
      if (!hasRank) {
        issues.push("Requires " + prerequisites.requiresRank.baseName +
          " Rank " + prerequisites.requiresRank.rank + ".");
      }
    }
    if (trait.isPath) {
      var otherPath = taken.some(function (takenTrait) {
        return takenTrait.isPath && slugify(takenTrait.baseName || takenTrait.name) !== trait.baseKey;
      });
      if (otherPath) issues.push("Requires no other Paths.");
    }
    return { ok: issues.length === 0, issues: issues, available: renown };
  }

  var reasons = [
    {
      id: "survival",
      name: "Survival",
      attribute: "BOD",
      attributeLabel: "Body",
      prompt: "The Blackout will not bury you. What keeps you moving when the food runs out?"
    },
    {
      id: "exploration",
      name: "Exploration",
      attribute: "AGL",
      attributeLabel: "Agility",
      prompt: "There is always another horizon. What are you looking for out there?"
    },
    {
      id: "community",
      name: "Community",
      attribute: "WIT",
      attributeLabel: "Wits",
      prompt: "No one survives alone. Who are you trying to protect?"
    },
    {
      id: "understanding",
      name: "Understanding",
      attribute: "SOL",
      attributeLabel: "Soul",
      prompt: "The Fall left questions. Which answer would change everything?"
    },
    {
      id: "power",
      name: "Power",
      attribute: "MEL",
      attributeLabel: "Melee",
      prompt: "Strength is the only law left. What do you want to be able to do?"
    },
    {
      id: "the-hunt",
      name: "The Hunt",
      attribute: "BLS",
      attributeLabel: "Ballistics",
      prompt: "Something is out there. What are you tracking, and why?"
    }
  ];

  var attributes = {
    keys: ["BOD", "AGL", "SOL", "WIT", "MEL", "BLS"],
    labels: {
      BOD: "Body",
      AGL: "Agility",
      SOL: "Soul",
      WIT: "Wits",
      MEL: "Melee",
      BLS: "Ballistics"
    },
    creationArray: [1, 1, 1, 2, 2, 3],
    baseMax: 4,
    absoluteMax: 10,
    reasonBonus: 1
  };

  var abilityIndex = {};
  var abilityList = [];

  function registerAbility(ability) {
    if (!ability || !ability.id || abilityIndex[ability.id]) return;
    abilityIndex[ability.id] = ability;
    abilityList.push(ability);
    (ability.options || []).forEach(function (option) {
      var child = {
        id: option.id,
        name: option.name,
        displayName: option.displayName,
        type: ability.optionMode === "one" ? "Style" : "Mutation option",
        kind: "option",
        summary: firstSentence(option.text),
        description: option.text,
        details: [],
        options: [],
        optionMode: "none",
        chooseAtCreation: false,
        source: ability.source,
        category: ability.category + "-option",
        parentId: ability.id,
        parentName: ability.displayName,
        fullText: option.text
      };
      if (!abilityIndex[child.id]) {
        abilityIndex[child.id] = child;
        abilityList.push(child);
      }
    });
  }

  mutations.forEach(function (entry) {
    entry.abilities.forEach(registerAbility);
  });
  origins.forEach(function (entry) {
    entry.abilities.forEach(registerAbility);
  });
  archetypes.forEach(function (entry) {
    entry.abilities.forEach(registerAbility);
  });
  skills.forEach(function (entry) {
    entry.abilities.forEach(registerAbility);
  });
  traits.forEach(function (entry) {
    entry.abilities.forEach(registerAbility);
  });

  var WEAPON_SOURCES = [
    ["melee-weapons", "MEL", "Melee"],
    ["ranged-weapons/pistol", "BLS", "Pistol"],
    ["ranged-weapons/buck", "BLS", "Buck"],
    ["ranged-weapons/rifle", "BLS", "Rifle"],
    ["ranged-weapons/flare", "BLS", "Flare"],
    ["ranged-weapons/archery", "BLS", "Archery"],
    ["ranged-weapons/misc", "BLS", "Misc"],
    ["rare-weapons", "BLS", "Rare"]
  ];

  function weaponsFromChapterTables(chapter, meta) {
    var weapons = [];
    if (!chapter) return weapons;
    (chapter.blocks || []).forEach(function (block) {
      if (block.type !== "table") return;
      var header = block.header || [];
      var nameIndex = header.indexOf("NAME");
      var tagsIndex = header.indexOf("TAGS");
      var limitIndex = header.indexOf("LIMIT");
      var damageIndex = header.indexOf("DAMAGE xHITS");
      if (nameIndex === -1 || damageIndex === -1) return;
      block.rows.forEach(function (row) {
        var tags = tagsIndex === -1 ? "" : (row[tagsIndex] || "");
        var weapon = {
          name: row[nameIndex] || "",
          limit: limitIndex === -1 ? "" : (row[limitIndex] || ""),
          damage: row[damageIndex] || "",
          tags: tags,
          source: chapter.id,
          size: /\bSMALL\b/i.test(tags) ? "small" : "large",
          heavy: /\bHEAVY\b/i.test(tags)
        };
        if (meta) {
          Object.keys(meta).forEach(function (key) {
            weapon[key] = meta[key];
          });
        }
        if (weapon.name) weapons.push(weapon);
      });
    });
    return weapons;
  }

  function buildWeaponCatalog() {
    var catalog = [];
    WEAPON_SOURCES.forEach(function (source) {
      weaponsFromChapterTables(chapterById[source[0]], {
        skill: source[1],
        category: source[2]
      }).forEach(function (weapon) {
        catalog.push(weapon);
      });
    });
    // Weapons granted by a mutation are real weapons but not chosen gear:
    // the Junker's built-in Super-Heated Item Thrower (S.H.I.T.) is one.
    groupChapters("mutations-and-more").forEach(function (chapter) {
      var restrictedTo = {
        kind: "mutation",
        id: chapter.id,
        key: slugify(chapter.title),
        name: chapter.title
      };
      weaponsFromChapterTables(chapter, {
        skill: "BLS",
        category: "Built-in",
        builtIn: true,
        magType: "",
        restrictedTo: restrictedTo
      }).forEach(function (weapon) {
        catalog.push(weapon);
      });
    });
    return catalog;
  }

  function attachBuiltInWeapons(catalog) {
    catalog.forEach(function (weapon) {
      if (!weapon.builtIn || !weapon.restrictedTo) return;
      var entry = mutations.find(function (candidate) {
        return candidate.id === weapon.restrictedTo.id;
      });
      if (!entry) return;
      entry.abilities.forEach(function (ability) {
        var text = String(ability.fullText || "").toLowerCase();
        if (text.indexOf(String(weapon.name).toLowerCase()) !== -1) {
          ability.weapon = weapon;
        }
      });
    });
  }

  var weaponCatalog = buildWeaponCatalog();
  attachBuiltInWeapons(weaponCatalog);

  var loadout = {
    patterns: [
      {
        id: "large-small",
        label: "1 Large + 1 Small",
        detail: "3 relevant Mags",
        large: 1,
        small: 1,
        mags: 3
      },
      {
        id: "small",
        label: "3 Small weapons",
        detail: "4 relevant Mags",
        large: 0,
        small: 3,
        mags: 4
      }
    ],
    armorTypes: [
      { id: "light", value: "1", label: "Light armor", armor: 1, body: 0 },
      { id: "medium", value: "2", label: "Medium armor", armor: 2, body: 1 },
      { id: "heavy", value: "4", label: "Heavy armor", armor: 4, body: 2 }
    ],
    heavyWeaponBody: 2,
    catalog: weaponCatalog
  };

  function buildIndex(entries) {
    var index = {};
    entries.forEach(function (entry) {
      index[entry.id] = entry;
      index[slugify(entry.name)] = entry;
      if (entry.slug) index[slugify(entry.slug)] = entry;
    });
    return index;
  }

  function lookup(index, key) {
    if (key === undefined || key === null) return null;
    return index[key] || index[slugify(key)] || null;
  }

  var mutationIndex = buildIndex(mutations);
  var originIndex = buildIndex(origins);
  var archetypeIndex = buildIndex(archetypes);
  var skillIndex = buildIndex(skills);
  var traitIndex = {};
  traits.forEach(function (trait) {
    traitIndex[trait.id] = trait;
    traitIndex[slugify(trait.id)] = trait;
    if (!traitIndex[slugify(trait.name)]) traitIndex[slugify(trait.name)] = trait;
    if (!traitIndex[trait.baseKey]) traitIndex[trait.baseKey] = trait;
  });
  var reasonIndex = {};
  reasons.forEach(function (reason) {
    reasonIndex[reason.id] = reason;
    reasonIndex[slugify(reason.name)] = reason;
  });

  function getMutation(key) { return lookup(mutationIndex, key); }
  function getOrigin(key) { return lookup(originIndex, key); }
  function getArchetype(key) { return lookup(archetypeIndex, key); }
  function getSkill(key) { return lookup(skillIndex, key); }
  function getTrait(key) {
    if (key === undefined || key === null) return null;
    return traitIndex[key] || traitIndex[slugify(key)] || null;
  }
  function getReason(key) {
    if (key === undefined || key === null) return null;
    return reasonIndex[key] || reasonIndex[slugify(key)] || null;
  }
  function getAbility(key) {
    if (key === undefined || key === null) return null;
    return abilityIndex[key] || abilityIndex[slugify(key)] || null;
  }

  function selectionParts(selection) {
    var value = selection || {};
    return {
      mutation: getMutation(value.mutation),
      origin: getOrigin(value.origin),
      archetype: getArchetype(value.archetype),
      reason: getReason(value.reason)
    };
  }

  function suggestedAttributes(key) {
    var archetype = getArchetype(key);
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

  function reasonBonus(reasonKey) {
    var reason = getReason(reasonKey);
    if (!reason) return null;
    return {
      id: reason.id,
      name: reason.name,
      attribute: reason.attribute,
      attributeLabel: reason.attributeLabel,
      amount: attributes.reasonBonus
    };
  }

  function finalAttributes(base, reasonKey) {
    var values = {};
    attributes.keys.forEach(function (key) {
      var value = Number((base || {})[key]);
      values[key] = isFinite(value) ? value : 0;
    });
    var bonus = reasonBonus(reasonKey);
    if (bonus && values[bonus.attribute] !== undefined) values[bonus.attribute] += 1;
    return values;
  }

  function fatigue(archetypeKey, body) {
    var archetype = getArchetype(archetypeKey);
    if (!archetype || !archetype.fatigue) return null;
    var value = archetype.fatigue.base + archetype.fatigue.perBody * (Number(body) || 0);
    return Math.max(archetype.fatigue.minimum || 0, value);
  }

  function originNonCombatRanks(origin) {
    if (!origin || !origin.training) return 0;
    if (origin.training.flexible) return origin.training.ranks || 0;
    if (origin.training.skill && nonCombatSkills.indexOf(origin.training.skill) !== -1) return 1;
    return 0;
  }

  function trainingBreakdown(selection) {
    var parts = selectionParts(selection);
    var components = [
      {
        key: "reason",
        label: parts.reason ? parts.reason.name : "Reason",
        ranks: parts.reason ? 2 : 0,
        note: parts.reason ? "2 ranks in up to 2 non-combat skills." : "Choose a reason."
      },
      {
        key: "archetype",
        label: parts.archetype ? parts.archetype.displayName : "Archetype",
        ranks: parts.archetype ? parts.archetype.nonCombatRanks : 0,
        note: parts.archetype ? parts.archetype.training : "Choose an archetype."
      },
      {
        key: "origin",
        label: parts.origin ? parts.origin.displayName : "Origin",
        ranks: originNonCombatRanks(parts.origin),
        note: parts.origin ? parts.origin.training.text : "Choose an origin."
      }
    ];
    return {
      components: components,
      total: components.reduce(function (sum, component) {
        return sum + component.ranks;
      }, 0)
    };
  }

  function combatTrainingFor(selection) {
    var parts = selectionParts(selection);
    var base = parts.archetype && parts.archetype.combatTraining
      ? parts.archetype.combatTraining
      : { mode: "none", count: 0, pool: [], skills: [], summary: "No combat training." };
    var granted = [];
    var notes = [];
    if (parts.mutation && parts.mutation.rules.combatTraining) {
      granted = granted.concat(parts.mutation.rules.combatTraining);
      notes.push(parts.mutation.displayName + " grants " +
        parts.mutation.rules.combatTraining.join(", ") + ".");
    }
    if (parts.origin && parts.origin.rules.replaceCombatTraining) {
      notes.push(parts.origin.displayName + " may replace one combat skill with " +
        parts.origin.rules.replaceCombatTraining + ".");
    }
    var mode = base.mode;
    if (!base.skills && !base.pool) mode = "none";
    if (mode === "none" && granted.length) mode = "granted";
    return {
      mode: mode,
      count: base.count || 0,
      pool: base.pool || [],
      skills: base.skills || [],
      granted: unique(granted),
      chosen: (selection && selection.combatTraining) || [],
      replaceWith: parts.origin && parts.origin.rules.replaceCombatTraining || "",
      summary: base.summary || "No combat training.",
      notes: notes
    };
  }

  function abilitiesFor(selection) {
    var parts = selectionParts(selection);
    var result = [];
    var seen = {};

    function add(ability) {
      if (!ability || seen[ability.id]) return;
      var copy = {};
      Object.keys(ability).forEach(function (key) {
        copy[key] = ability[key];
      });
      var chosenOption = null;
      if (ability.options && ability.options.length && selection && selection.abilityChoices) {
        var choice = selection.abilityChoices[ability.id];
        chosenOption = ability.options.find(function (option) {
          return option.id === choice || slugify(option.name) === slugify(choice);
        }) || null;
      }
      copy.chosenOption = chosenOption;
      seen[ability.id] = true;
      result.push(copy);
    }

    if (parts.mutation) parts.mutation.abilities.forEach(add);
    if (parts.origin && !(parts.mutation && parts.mutation.rules.skipsOrigin)) {
      parts.origin.abilities.forEach(add);
    }
    if (parts.archetype) parts.archetype.abilities.forEach(add);

    ((selection && selection.traits) || []).forEach(function (key) {
      var trait = getTrait(key);
      if (!trait) return;
      trait.abilities.forEach(add);
    });

    Object.keys((selection && selection.skillAbilities) || {}).forEach(function (skillName) {
      var skill = getSkill(skillName);
      if (!skill) return;
      var chosen = selection.skillAbilities[skillName] || [];
      chosen.forEach(function (abilityId) {
        var ability = getAbility(abilityId);
        if (!ability || ability.category !== "skill" || ability.skill !== skill.name) {
          ability = skill.abilities.find(function (candidate) {
            return candidate.id === abilityId ||
              slugify(candidate.name) === slugify(abilityId);
          }) || null;
        }
        if (ability) {
          var copy = {};
          Object.keys(ability).forEach(function (key) { copy[key] = ability[key]; });
          copy.skill = skill.name;
          copy.chosenForSkill = true;
          if (!seen[copy.id]) {
            seen[copy.id] = true;
            result.push(copy);
          }
        }
      });
    });

    return result;
  }

  function skillChoicesFor(selection) {
    return skills.map(function (skill) {
      var rank = Number(((selection && selection.skills) || {})[skill.name]) || 0;
      var chosen = ((selection && selection.skillAbilities) || {})[skill.name] || [];
      return {
        skill: skill,
        rank: rank,
        chosen: chosen,
        abilities: skill.abilities
      };
    }).filter(function (entry) {
      return entry.rank > 0;
    });
  }

  function attributesValid(base) {
    var total = 0;
    var valid = true;
    attributes.keys.forEach(function (key) {
      var value = Number((base || {})[key]);
      if (!isFinite(value) || value < 0 || value > attributes.baseMax ||
          Math.floor(value) !== value) {
        valid = false;
      }
      total += isFinite(value) ? value : 0;
    });
    return { valid: valid && total === 10, total: total };
  }

  function creationAbilityChoices(selection) {
    var parts = selectionParts(selection);
    var abilities = [];
    [parts.mutation, parts.origin, parts.archetype].forEach(function (entry) {
      if (!entry) return;
      if (entry.rules && entry.rules.skipsOrigin && entry === parts.origin) return;
      entry.abilities.forEach(function (ability) {
        if (ability.chooseAtCreation && ability.options.length) abilities.push(ability);
      });
    });
    return abilities;
  }

  function abilityChoiceProblems(selection) {
    var problems = [];
    creationAbilityChoices(selection).forEach(function (ability) {
      var choice = selection && selection.abilityChoices
        ? selection.abilityChoices[ability.id]
        : "";
      var valid = ability.options.some(function (option) {
        return option.id === choice || slugify(option.name) === slugify(choice);
      });
      if (!valid) {
        problems.push("Choose a " + ability.displayName + " option.");
      }
    });
    return problems;
  }

  function trainingProblems(selection) {
    var problems = [];
    var ranks = (selection && selection.skills) || {};
    var used = 0;
    nonCombatSkills.forEach(function (name) {
      var rank = Number(ranks[name]) || 0;
      if (rank < 0 || rank > 2 || Math.floor(rank) !== rank) {
        problems.push(name + " must have 0, 1, or 2 ranks.");
      }
      used += rank;
    });
    var budget = trainingBreakdown(selection).total;
    if (used > budget) {
      problems.push("You have spent " + used + " training ranks but only " + budget + " are available.");
    }

    skills.forEach(function (skill) {
      var rank = Number(ranks[skill.name]) || 0;
      if (!rank) return;
      var chosen = ((selection && selection.skillAbilities) || {})[skill.name] || [];
      var valid = unique(chosen.filter(function (id) {
        return skill.abilities.some(function (ability) {
          return ability.id === id || slugify(ability.name) === slugify(id);
        });
      }));
      if (valid.length !== rank) {
        problems.push("Choose one " + skill.name + " ability for each of its " +
          rank + " rank" + (rank === 1 ? "" : "s") + ".");
      }
    });

    var combat = combatTrainingFor(selection);
    if (combat.mode === "choice") {
      var pool = combat.pool.filter(function (name) {
        return combat.granted.indexOf(name) === -1;
      });
      var validCombat = unique(combat.chosen.filter(function (name) {
        return pool.indexOf(name) !== -1;
      }));
      if (validCombat.length !== combat.count) {
        problems.push("Choose exactly " + combat.count + " combat skills.");
      }
    }
    return problems;
  }

  function validateSelection(selection) {
    var parts = selectionParts(selection);
    var problems = [];
    if (!parts.mutation) problems.push("Choose a mutation.");
    if (!(parts.mutation && parts.mutation.rules.skipsOrigin) && !parts.origin) {
      problems.push("Choose an origin, or a Junker mutation to skip it.");
    }
    if (!parts.reason) problems.push("Choose a reason.");
    if (!parts.archetype) problems.push("Choose an archetype.");
    var attributeState = attributesValid(selection && selection.attributes);
    if (!attributeState.valid) {
      problems.push("Assign exactly 10 points, with every attribute between 0 and " +
        attributes.baseMax + ".");
    }
    problems = problems.concat(abilityChoiceProblems(selection));
    problems = problems.concat(trainingProblems(selection));
    return { ok: problems.length === 0, problems: problems };
  }

  function armorOptions(selection) {
    var parts = selectionParts(selection);
    var attrs = finalAttributes(selection && selection.attributes, selection && selection.reason);
    var mutation = parts.mutation;
    var origin = parts.origin;
    if (mutation && mutation.rules.cannotWearArmor) {
      var natural = mutation.rules.naturalArmor ||
        (mutation.rules.builtInPoweredArmor ? 4 : 0);
      return [{
        id: "natural",
        value: String(natural),
        label: (mutation.rules.builtInPoweredArmor ? "Powered body armor" : "Natural carapace") +
          " (Armor " + natural + ")",
        armor: natural,
        baseArmor: natural,
        bonusArmor: 0,
        natural: true
      }];
    }
    var bonus = mutation && mutation.rules.bonusArmor ? mutation.rules.bonusArmor : 0;
    var options = [];
    var light = loadout.armorTypes[0];
    var medium = loadout.armorTypes[1];
    var heavy = loadout.armorTypes[2];
    options.push({
      id: light.id,
      value: light.value,
      label: "Light armor" + (bonus ? " +" + bonus : "") +
        " (Armor " + (light.armor + bonus) + ")",
      armor: light.armor + bonus,
      baseArmor: light.armor,
      bonusArmor: bonus
    });
    if (attrs.BOD >= medium.body || (mutation && mutation.rules.noArmorBodyRequirement)) {
      options.push({
        id: medium.id,
        value: medium.value,
        label: "Medium armor" + (bonus ? " +" + bonus : "") +
          " (Armor " + (medium.armor + bonus) + ")",
        armor: medium.armor + bonus,
        baseArmor: medium.armor,
        bonusArmor: bonus
      });
    }
    if (origin && origin.rules.canStartHeavyArmor &&
        (attrs.BOD >= heavy.body ||
         (mutation && mutation.rules.noArmorBodyRequirement))) {
      options.push({
        id: heavy.id,
        value: heavy.value,
        label: "Heavy armor" + (bonus ? " +" + bonus : "") +
          " (Armor " + (heavy.armor + bonus) + ")",
        armor: heavy.armor + bonus,
        baseArmor: heavy.armor,
        bonusArmor: bonus
      });
    }
    return options;
  }

  function normalizedArmor(selection, value) {
    var options = armorOptions(selection);
    var match = options.find(function (option) {
      return String(option.value) === String(value);
    });
    return match || options[0] || null;
  }

  function derive(selection, armorValue) {
    var parts = selectionParts(selection);
    var attrs = finalAttributes(selection && selection.attributes, selection && selection.reason);
    var armor = normalizedArmor(selection, armorValue);
    var fatigueValue = fatigue(selection && selection.archetype, attrs.BOD);
    var stressBonus = parts.origin && parts.origin.rules.stressThresholdBonus
      ? parts.origin.rules.stressThresholdBonus
      : 0;
    var heavyWithoutAgility = armor && armor.baseArmor === 4 &&
      !(parts.mutation && parts.mutation.rules.builtInPoweredArmor);
    return {
      attributes: attrs,
      fatigue: fatigueValue,
      defense: (heavyWithoutAgility ? 0 : attrs.AGL) + (armor ? armor.armor : 0),
      stressThreshold: attrs.WIT + attrs.SOL + stressBonus,
      stressThresholdBonus: stressBonus,
      armor: armor,
      reasonBonus: reasonBonus(selection && selection.reason)
    };
  }

  function weaponSize(weapon) {
    if (!weapon) return "large";
    if (weapon.size) return weapon.size;
    return /\bSMALL\b/i.test(String(weapon.tags || "")) ? "small" : "large";
  }

  function weaponIsHeavy(weapon) {
    if (!weapon) return false;
    if (weapon.heavy !== undefined) return !!weapon.heavy;
    return /\bHEAVY\b/i.test(String(weapon.tags || ""));
  }

  function loadoutPattern(id) {
    return loadout.patterns.find(function (pattern) {
      return pattern.id === id;
    }) || loadout.patterns[0];
  }

  function weaponsValid(weapons, patternId, body) {
    var pattern = loadoutPattern(patternId);
    var counts = { large: 0, small: 0 };
    var heavy = false;
    (weapons || []).forEach(function (weapon) {
      if (weapon && weapon.builtIn) return;
      counts[weaponSize(weapon)] += 1;
      if (weaponIsHeavy(weapon)) heavy = true;
    });
    if (heavy && (Number(body) || 0) < loadout.heavyWeaponBody) {
      return {
        ok: false,
        counts: counts,
        pattern: pattern,
        message: "Heavy weapons require BOD " + loadout.heavyWeaponBody + "."
      };
    }
    var ok = counts.large === pattern.large && counts.small === pattern.small;
    return {
      ok: ok,
      counts: counts,
      pattern: pattern,
      message: ok ? "" : "Choose exactly " + pattern.large + " Large and " +
        pattern.small + " Small weapons."
    };
  }

  var weaponTagDefinitions = {
    SMALL: "Can be wielded in one hand and takes 1 Inventory slot.",
    LARGE: "Requires two hands to wield and takes 2 Inventory slots.",
    HEAVY: "Attack Actions with Heavy weapons go at the end of Priority. Heavy weapons require BOD 2 to start with.",
    ACCURATE: "Accurate weapons crit on attack rolls of 5 and 6.",
    ARCHERY: "Large, Silenced bows. Reload one free hand immediately after attacking; arrows replace Mags. One quiver holds up to 9 arrows.",
    BREACHER: "The first time an attack with Breacher deals damage, lower the target’s Defense by X for that combat.",
    BURN: "A Hit deals X additional Fire damage at the start of each of the target’s turns until they take the Drop and Roll Minor Action.",
    AUTOMATIC: "Add Xd6 to the attack roll after Ease and Difficulty. These dice cannot crit and cannot cause a misfire.",
    REND: "Reduce the target’s Defense by X against this weapon’s attacks. Rend cannot reduce Armor below 1.",
    SILENCED: "Silenced weapons do not give away your position when used while Hidden outside Melee range.",
    SPREAD: "No attack roll: one target in close range and all creatures within Melee range of it suffer 1d6 Hits. Difficulty subtracts Hits; Ease adds Hits, to a maximum of 6.",
    SCOPED: "Can shoot at very far range as if it were far, but has Difficulty there unless you can see normally in total darkness. Serious Difficulty in Melee range.",
    INFECTED: "If the attack Hits and is more successful than the target’s BOD, the target is poisoned for 6 rounds.",
    UNSTABLE: "Reloading an Unstable weapon always requires a Misfire Fix Action.",
    CONCEALED: "The armor can be hidden while worn. A successful Search Action can discern it.",
    IMPACT: "Reduce incoming bullet damage by X, to a minimum of 1.",
    PADDED: "Reduce incoming Melee or Fire damage by X, to a minimum of 1.",
    POWERED: "Powered armor is always Heavy. Once per Rest, when Hit, choose not to be Hit as the armor deflects the attack."
  };

  function parseWeaponTags(tags) {
    return String(tags || "").split(",").map(function (raw) {
      var text = cleanText(raw).replace(/\*+$/, "").trim();
      if (!text) return null;
      var upper = text.toUpperCase();
      var match = upper.match(/^([A-Z]+)\s*(.*)$/);
      var key = match ? match[1] : upper;
      var value = match ? cleanText(match[2]) : "";
      return {
        raw: cleanText(raw),
        name: text,
        key: key,
        value: value,
        description: weaponTagDefinitions[key] || "Weapon tag from the Blackout rules.",
        hasValue: !!value
      };
    }).filter(Boolean);
  }

  function weaponTag(tag) {
    var parsed = parseWeaponTags(tag);
    return parsed.length ? parsed[0] : null;
  }

  var magnitudeWords = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  function numericPart(value) {
    var normalized = cleanText(value).toLowerCase();
    if (/^\d+$/.test(normalized)) return Number(normalized);
    if (magnitudeWords[normalized]) return magnitudeWords[normalized];
    var match = normalized.match(/^(\d+)/);
    return match ? Number(match[1]) : 0;
  }

  function damageExpression(expression, attributes) {
    var text = cleanText(expression);
    if (!text) return { value: null, text: "", dice: false };
    if (/^[*]d6$/i.test(text)) return { value: null, text: "1d6", dice: true };
    var diceMatch = text.match(/^(\d+d6)$/i);
    if (diceMatch) return { value: null, text: diceMatch[1], dice: true };
    var total = 0;
    var pieces = [];
    var valid = true;
    text.split("+").forEach(function (part) {
      var token = cleanText(part);
      if (!token) return;
      if (/^\d+$/.test(token)) {
        total += Number(token);
        pieces.push(token);
        return;
      }
      if (attributes && Object.prototype.hasOwnProperty.call(attributes, token.toUpperCase())) {
        var key = token.toUpperCase();
        total += Number(attributes[key]) || 0;
        pieces.push(key + " " + (Number(attributes[key]) || 0));
        return;
      }
      var dice = token.match(/^(\d+)d6$/i);
      if (dice) {
        pieces.push(dice[1] + "d6");
        valid = false;
        return;
      }
      valid = false;
    });
    return { value: valid ? total : null, text: pieces.join(" + "), dice: !valid };
  }

  function evaluateWeaponDamage(formula, attributes, weapon) {
    var raw = cleanText(formula);
    var result = {
      formula: raw,
      perHit: null,
      perHitText: "",
      hits: null,
      hitsText: "",
      total: null,
      totalText: "",
      damageType: "",
      summary: raw || "—",
      variable: false
    };
    if (!raw) return result;
    var typeMatch = raw.match(/\s+(Fire|Force|Necrotic|Acid|Cold)\s*$/i);
    if (typeMatch) {
      result.damageType = displayTitle(typeMatch[1]);
      raw = raw.slice(0, typeMatch.index).trim();
    }
    var unarmed = raw.match(/^BOD\s*xAGL\s*\(min\s*1\s*x1\)$/i);
    if (unarmed) {
      var body = Number(attributes && attributes.BOD) || 0;
      var agility = Math.max(1, Number(attributes && attributes.AGL) || 0);
      result.perHit = body;
      result.perHitText = "BOD " + body;
      result.hits = agility;
      result.hitsText = "AGL " + agility;
      result.total = body * agility;
      result.totalText = String(result.total);
      result.summary = body + " × " + agility + " hits = " + result.total;
      return result;
    }
    var match = raw.match(/^(.*?)\s*x\s*(\*|\d+)$/i);
    if (!match) {
      result.perHitText = raw;
      result.summary = raw;
      return result;
    }
    var hitPart = match[2];
    var damage = damageExpression(match[1], attributes || {});
    result.perHit = damage.value;
    result.perHitText = damage.text || match[1];
    result.variable = hitPart === "*" || damage.dice;
    if (hitPart === "*") {
      var tagText = weapon && weapon.tags ? weapon.tags : result.formula;
      result.hitsText = /spread/i.test(tagText) ? "1d6" : "2d6 (best)";
    } else {
      result.hits = Number(hitPart);
      result.hitsText = String(result.hits);
    }
    if (result.perHit !== null && result.hits !== null) {
      result.total = result.perHit * result.hits;
      result.totalText = String(result.total);
      result.summary = result.perHit + " × " + result.hits + " hit" +
        (result.hits === 1 ? "" : "s") + " = " + result.total;
    } else if (result.perHit !== null) {
      result.summary = result.perHit + " per hit × " + result.hitsText +
        (result.hits === 1 ? " hit" : " hits");
    } else {
      result.summary = result.perHitText + " × " + result.hitsText +
        (result.hits === 1 ? " hit" : " hits");
    }
    if (result.damageType) result.summary += " " + result.damageType;
    return result;
  }

  var inventoryRules = {
    baseSlots: 5,
    maxItems: 12,
    weaponSlots: { small: 1, large: 2 },
    magSlots: 1,
    itemSlots: 1
  };

  function inventoryCapacity(selection, bagBonus) {
    var body = Number(selection && selection.attributes && selection.attributes.BOD) || 0;
    var origin = getOrigin(selection && selection.origin);
    var originBonus = origin && origin.rules && origin.rules.extraInventory
      ? origin.rules.extraInventory
      : 0;
    var bonus = Math.min(5, Math.max(0, Number(bagBonus) || 0));
    return {
      base: inventoryRules.baseSlots,
      body: body,
      origin: originBonus,
      bag: bonus,
      slots: inventoryRules.baseSlots + body + originBonus + bonus,
      maxItems: inventoryRules.maxItems
    };
  }

  function inventorySummary(selection, options) {
    var opts = options || {};
    var capacity = inventoryCapacity(selection, opts.bagBonus);
    var weapons = (opts.weapons || []).filter(function (weapon) {
      return !(weapon && weapon.builtIn);
    });
    var items = opts.items || [];
    var mags = opts.mags || {};
    var weaponSlots = weapons.reduce(function (sum, weapon) {
      return sum + (weaponSize(weapon) === "small"
        ? inventoryRules.weaponSlots.small
        : inventoryRules.weaponSlots.large);
    }, 0);
    var itemSlots = items.reduce(function (sum, item) {
      return sum + (Number(item.slots) || 0);
    }, 0);
    var magCount = Object.keys(mags).reduce(function (sum, key) {
      return sum + (Number(mags[key]) || 0);
    }, 0);
    var magSlots = magCount * inventoryRules.magSlots;
    return {
      capacity: capacity,
      weaponSlots: weaponSlots,
      itemSlots: itemSlots,
      magSlots: magSlots,
      magCount: magCount,
      used: weaponSlots + itemSlots + magSlots,
      itemCount: weapons.length + items.length + magCount,
      slotsLeft: capacity.slots - (weaponSlots + itemSlots + magSlots),
      itemSlotsLeft: capacity.maxItems - (weapons.length + items.length + magCount),
      overSlots: weaponSlots + itemSlots + magSlots > capacity.slots,
      overItems: weapons.length + items.length + magCount > capacity.maxItems
    };
  }

  function magTypeForWeapon(weapon) {
    if (!weapon) return "";
    if (weapon.magType !== undefined && weapon.magType !== null) return weapon.magType;
    var category = String(weapon.category || "").toLowerCase();
    var name = String(weapon.name || "").toLowerCase();
    if (weapon.skill === "MEL" || /melee/.test(category) ||
        /unarmed|machete|sword|axe|club|hammer|knife|spear|chainsaw/.test(name)) return "";
    if (/pistol|revolver|autopistol|submachine/.test(name)) return "Pistol";
    if (/shotgun|sawed-off|riotgun/.test(name)) return "Buck";
    if (/rifle|sniper|springfield|winchester|kalashnikov/.test(name)) return "Rifle";
    if (/flare|flamethrower/.test(name)) return "Flare";
    if (/bow|archery/.test(name) || /archery/.test(category)) return "Archery";
    if (/pistol/.test(category)) return "Pistol";
    if (/buck/.test(category)) return "Buck";
    if (/rifle/.test(category)) return "Rifle";
    if (/flare/.test(category)) return "Flare";
    if (/melee/.test(category)) return "";
    if (/rare/.test(category)) return "Rare";
    return "Misc";
  }

  function abilityTypeGroup(ability) {
    var type = String(ability && ability.type || "").toLowerCase();
    if (/passive/.test(type)) return "passive";
    if (/downtime/.test(type)) return "downtime";
    if (/(major action|minor action|reaction|any action)/.test(type)) return "actions";
    if (/active/.test(type)) return "active";
    return "other";
  }

  function abilityUsage(ability, keyStat) {
    var type = String(ability && ability.type || "").toLowerCase();
    var key = Math.max(1, Number(keyStat) || 1);
    var restMatch = type.match(/(\d+)\s*\/\s*r/);
    if (restMatch) {
      return { limited: true, max: Number(restMatch[1]), reset: "rest",
        label: restMatch[1] + "/Rest" };
    }
    if (/\*\s*\/\s*d(?:owntime)?/.test(type)) {
      return { limited: true, max: key, reset: "day", label: "Key Stat/Day" };
    }
    if (/1\s*\/\s*d/.test(type)) {
      return { limited: true, max: 1, reset: "day", label: "1/Day" };
    }
    if (/downtime/.test(type)) {
      return { limited: true, max: 1, reset: "day", label: "1/Downtime" };
    }
    return { limited: false, max: 0, reset: "", label: "" };
  }

  var abilitiesBySource = {};
  abilityList.forEach(function (ability) {
    var sourceId = ability.source && ability.source.id;
    if (!sourceId) return;
    if (!abilitiesBySource[sourceId]) abilitiesBySource[sourceId] = [];
    abilitiesBySource[sourceId].push(ability);
  });

  var rules = {
    version: 1,
    attributes: attributes,
    reasons: reasons,
    mutations: mutations,
    origins: origins,
    archetypes: archetypes,
    skills: skills,
    traits: traits,
    combatSkills: COMBAT_SKILLS,
    loadout: loadout,
    abilities: {
      all: abilityList,
      topLevel: abilityList.filter(function (ability) {
        return ability.kind !== "option";
      }),
      options: abilityList.filter(function (ability) {
        return ability.kind === "option";
      }),
      byId: abilityIndex,
      bySource: abilitiesBySource
    },
    getMutation: getMutation,
    getOrigin: getOrigin,
    getArchetype: getArchetype,
    getSkill: getSkill,
    getTrait: getTrait,
    getReason: getReason,
    getAbility: getAbility,
    getAbilitiesForSource: function (sourceId) {
      return abilitiesBySource[sourceId] || [];
    },
    suggestedAttributes: suggestedAttributes,
    reasonBonus: reasonBonus,
    finalAttributes: finalAttributes,
    fatigue: fatigue,
    trainingBreakdown: trainingBreakdown,
    originNonCombatRanks: originNonCombatRanks,
    combatTrainingFor: combatTrainingFor,
    abilitiesFor: abilitiesFor,
    skillChoicesFor: skillChoicesFor,
    creationAbilityChoices: creationAbilityChoices,
    attributesValid: attributesValid,
    trainingProblems: trainingProblems,
    abilityChoiceProblems: abilityChoiceProblems,
    validateSelection: validateSelection,
    traitPrerequisites: traitPrerequisites,
    traitAvailability: traitAvailability,
    armorOptions: armorOptions,
    normalizedArmor: normalizedArmor,
    derive: derive,
    weaponSize: weaponSize,
    weaponIsHeavy: weaponIsHeavy,
    loadoutPattern: loadoutPattern,
    weaponsValid: weaponsValid,
    weaponTagDefinitions: weaponTagDefinitions,
    parseWeaponTags: parseWeaponTags,
    weaponTag: weaponTag,
    evaluateWeaponDamage: evaluateWeaponDamage,
    inventoryRules: inventoryRules,
    inventoryCapacity: inventoryCapacity,
    inventorySummary: inventorySummary,
    magTypeForWeapon: magTypeForWeapon,
    abilityTypeGroup: abilityTypeGroup,
    abilityUsage: abilityUsage,
    nonCombatSkills: nonCombatSkills,
    combatSkillNames: combatSkillNames
  };

  window.BLACKOUT_RULES = rules;
}());
