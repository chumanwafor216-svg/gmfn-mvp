export type LegacyDepartment = {
  key: string;
  name: string;
};

export type LegacySourceStream = {
  key: string;
  name: string;
};

export type LegacyStructure = {
  productName: "Legacy";
  tagline: "Bridging the Gap";
  department: LegacyDepartment;
  sourceStream: LegacySourceStream;
};

export const LEGACY_DEPARTMENTS: LegacyDepartment[] = [
  { key: "business-enterprise", name: "Business & Enterprise" },
  { key: "economics-finance", name: "Economics & Finance" },
  { key: "leadership-management", name: "Leadership & Management" },
  { key: "psychology-personal-growth", name: "Psychology & Personal Growth" },
  { key: "community-society-values", name: "Community, Society & Values" },
];

export const LEGACY_SOURCE_STREAMS: LegacySourceStream[] = [
  { key: "gsn-activity", name: "GSN activity and evidence" },
  { key: "practical-knowledge", name: "Practical and professional knowledge" },
  { key: "research-knowledge", name: "Academic and research knowledge" },
  { key: "cultural-wisdom", name: "Cultural traditions and proverbs" },
  { key: "faith-wisdom", name: "Faith and religious traditions" },
];

function safeText(value: unknown): string {
  return String(value ?? "").trim();
}

function byKey<T extends { key: string }>(items: T[], key: string, fallback: T): T {
  return items.find((item) => item.key === key) || fallback;
}

export function legacyStructureForWisdom(input: any): LegacyStructure {
  const suppliedDepartmentKey = safeText(
    input?.departmentKey || input?.legacy_structure?.department?.key
  );
  const suppliedSourceKey = safeText(
    input?.sourceStreamKey || input?.legacy_structure?.source_stream?.key
  );
  const primaryText = [input?.category, input?.subcategory, input?.title]
    .map(safeText)
    .join(" ")
    .toLowerCase();
  const text = [
    input?.category,
    input?.subcategory,
    input?.title,
    input?.proverb,
    input?.sourceAttribution,
  ]
    .map(safeText)
    .join(" ")
    .toLowerCase();

  let departmentKey = suppliedDepartmentKey || "business-enterprise";
  if (!suppliedDepartmentKey) {
    const classificationText = primaryText || text;
    if (/finance|saving|repayment|loan|money|capital|pricing|contribution|rosca|economic|borrowing/.test(classificationText)) {
      departmentKey = "economics-finance";
    } else if (/governance|leadership|management|admin|approval|responsibility|negotiation|team|oversight/.test(classificationText)) {
      departmentKey = "leadership-management";
    } else if (/psychology|habit|discipline|confidence|resilience|motivation|self-control|self mastery|focus|commitment/.test(classificationText)) {
      departmentKey = "psychology-personal-growth";
    } else if (/community|trust|identity|support|ethics|values|society|culture|faith|religion|membership|dispute|relationship|cooperation|onboarding/.test(classificationText)) {
      departmentKey = "community-society-values";
    }
  }

  let sourceKey = suppliedSourceKey || "practical-knowledge";
  const sourceType = safeText(input?.sourceType || input?.source_type).toLowerCase();
  if (!suppliedSourceKey) {
    if (sourceType === "gsn_activity") sourceKey = "gsn-activity";
    else if (sourceType === "faith_tradition" || /faith|religion|scripture|bible|quran|torah/.test(text)) sourceKey = "faith-wisdom";
    else if (sourceType === "cultural_tradition" || /proverb|tradition|traditional|cultural|oral wisdom/.test(text)) sourceKey = "cultural-wisdom";
    else if (sourceType === "research_field") sourceKey = "research-knowledge";
  }

  return {
    productName: "Legacy",
    tagline: "Bridging the Gap",
    department: byKey(LEGACY_DEPARTMENTS, departmentKey, LEGACY_DEPARTMENTS[0]),
    sourceStream: byKey(
      LEGACY_SOURCE_STREAMS,
      sourceKey,
      LEGACY_SOURCE_STREAMS[1]
    ),
  };
}
