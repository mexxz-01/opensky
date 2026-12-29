const { languageCode } = require("./languages");
const { pointerMode } = require("./input-guard");

// Settings apply one at a time, as soon as someone changes them. Each has its
// own check, so a window can't store anything else.
const flag = (value) => typeof value === "boolean";
const options = {
  voice: flag,
  autoListen: flag,
  localVoice: flag,
  slow: flag,
  pointerEyeSize: (value) => ["small", "medium", "large"].includes(value),
  pointerTailLength: (value) =>
    ["off", "short", "long", "extra"].includes(value),
  pointerGlideSpeed: (value) =>
    ["fast", "medium", "slow", "glacial"].includes(value),
  pointerProfile: (value) =>
    ["presenter", "precision", "gaming", "minimal"].includes(value),
  pointerColor: (value) =>
    typeof value === "string" && /^#([0-9a-fA-F]{3,6})$/.test(value),
  pointerShape: (value) =>
    ["arrow", "dot", "crosshair", "ring"].includes(value),
  pointerSize: (value) =>
    typeof value === "number" && [24, 34, 48].includes(value),
  pointerOpacity: (value) =>
    typeof value === "number" && value >= 0 && value <= 1,
  shareControls: flag,
  oneWindow: flag,
  automaticUpdates: flag,
  reviewMode: (value) => ["matters", "all", "never"].includes(value),
  speed: (value) => ["", "priority", "ultrafast"].includes(value),
  pointerMode: (value) => value === pointerMode(value),
  language: (value) =>
    typeof value === "string" && languageCode(value) === value,
  preferences: (value) => typeof value === "string" && value.length <= 3000,
  show: (value) => ["bar", "dock", "both"].includes(value),
  setupStep: (value) =>
    typeof value === "string" && /^[a-z]{1,20}$/.test(value),
  aiTakeover: flag,
  logCommands: flag,
  sessionTimeout: flag,
  sessionTimeoutMinutes: (value) =>
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 1 &&
    value <= 10080,
  allowedApps: (value) =>
    Array.isArray(value) &&
    value.every((app) => typeof app === "string" && app),
  macros: (value) =>
    value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.values(value).every(
      (list) =>
        Array.isArray(list) &&
        list.every(
          (c) =>
            c &&
            typeof c === "object" &&
            !Array.isArray(c) &&
            typeof c.action === "string",
        ),
    ),
  schedule: (value) =>
    Array.isArray(value) &&
    value.every(
      (job) =>
        job &&
        typeof job === "object" &&
        !Array.isArray(job) &&
        typeof job.macro === "string" &&
        job.macro.length > 0 &&
        typeof job.at === "number" &&
        Number.isFinite(job.at) &&
        typeof job.done === "boolean",
    ),
  profiles: (value) =>
    value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.entries(value).every(
      ([name, profile]) =>
        name.length > 0 &&
        profile &&
        typeof profile === "object" &&
        !Array.isArray(profile) &&
        (profile.pointerProfile === undefined ||
          profile.pointerProfile === "" ||
          ["presenter", "precision", "gaming", "minimal"].includes(
            profile.pointerProfile,
          )) &&
        (profile.pointerColor === undefined ||
          profile.pointerColor === "" ||
          (typeof profile.pointerColor === "string" &&
            /^#([0-9a-fA-F]{3,6})$/.test(profile.pointerColor))) &&
        (profile.pointerSize === undefined ||
          (typeof profile.pointerSize === "number" &&
            [24, 34, 48].includes(profile.pointerSize))) &&
        (profile.pointerGlideSpeed === undefined ||
          ["fast", "medium", "slow", "glacial"].includes(
            profile.pointerGlideSpeed,
          )),
    ),
  rateLimit: flag,
  rateLimitPerMinute: (value) =>
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 1 &&
    value <= 600,
};
function setOption(config, name, value) {
  if (!Object.hasOwn(options, name) || !options[name](value))
    throw Error("That setting couldn’t be changed.");
  const next = { ...config, [name]: value };
  // This is their own choice now, so an update leaves it alone.
  if (name === "reviewMode") next.asksLess = true;
  return next;
}
module.exports = { setOption };
