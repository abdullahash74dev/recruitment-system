import { describe, it, expect } from "vitest";
import skill from "../../docs/security/SECURITY_SKILL.md?raw";
import prompt from "../../docs/security/SECURITY_AUDIT_PROMPT.md?raw";
import installedSkill from "../../.claude/skills/security-audit/SKILL.md?raw";

describe("security skill file", () => {
  it("embeds the current audit prompt verbatim", () => {
    const body = prompt.trim().replace(/ابدأ الآن بالخطوة 1\.$/, "").trim();
    expect(skill).toContain(body);
  });

  it("has skill frontmatter and the action plan part", () => {
    expect(skill.startsWith("---\nname: security-audit-and-action-plan\n")).toBe(true);
    expect(skill).toContain("# الجزء الثاني: خطة العمل الأمنية");
    expect(skill).toContain("# الجزء الثالث: القوالب");
  });

  it("is installed as a project skill, identical to the shareable file", () => {
    expect(installedSkill).toBe(skill);
  });
});
