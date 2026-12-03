import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { catalogTeams } from "./index.js";
import { parseFrontmatterMarkdown } from "./frontmatter.js";

const PACKAGE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const COMPANY_SLUGS = [
  "ad-agency",
  "law-firm",
  "media-house",
  "sales-marketing-agency",
  "software-company",
  "venture-studio",
];

const REQUIRED_ROUTINES = ["morning-standup", "evening-standup", "weekly-revenue-review"];
const REQUIRED_LOCAL_SKILLS = ["standup-brief", "hire-proposal", "revenue-review", "team-room"];

const companyTeams = catalogTeams.filter((team) => team.category === "companies");

function readFrontmatter(team: (typeof catalogTeams)[number], filePath: string) {
  const raw = fs.readFileSync(path.join(PACKAGE_DIR, team.path, filePath), "utf8");
  return parseFrontmatterMarkdown(raw).frontmatter;
}

describe("zero-company templates", () => {
  it("ships one optional template per company type", () => {
    expect(companyTeams.map((team) => team.slug).sort()).toEqual(COMPANY_SLUGS);
    for (const team of companyTeams) {
      expect(team.kind).toBe("optional");
      expect(team.compatibility).toBe("compatible");
      expect(["markdown_only", "assets"]).toContain(team.trustLevel);
    }
  });

  it("roots every company at a chief of staff that can hire", () => {
    for (const team of companyTeams) {
      expect(team.rootAgentSlugs, team.slug).toEqual(["chief-of-staff"]);
      const yaml = fs.readFileSync(path.join(PACKAGE_DIR, team.path, ".paperclip.yaml"), "utf8");
      expect(yaml, team.slug).toMatch(/chief-of-staff:\s*\n\s*permissions:\s*\n\s*canCreateAgents: true/);
    }
  });

  it("includes the standup, hiring and revenue operating rhythm", () => {
    for (const team of companyTeams) {
      const taskSlugs = team.files
        .filter((file) => file.kind === "task")
        .map((file) => String(readFrontmatter(team, file.path).slug));
      for (const routine of REQUIRED_ROUTINES) {
        expect(taskSlugs, `${team.slug} routine ${routine}`).toContain(routine);
      }
      const localSkills = team.requiredSkills.filter((skill) => skill.type === "local").map((skill) => skill.ref);
      for (const skill of REQUIRED_LOCAL_SKILLS) {
        expect(localSkills.some((ref) => ref.includes(skill)), `${team.slug} skill ${skill}`).toBe(true);
      }
    }
  });

  it("gives sales and marketing roles an inbox, a follow-up routine and a playbook", () => {
    for (const team of companyTeams) {
      const agents = team.files
        .filter((file) => file.kind === "agent")
        .map((file) => readFrontmatter(team, file.path));
      const emailAgents = agents.filter((agent) => ((agent.skills as string[]) ?? []).includes("email-outreach"));
      expect(emailAgents.length, `${team.slug} email roles`).toBeGreaterThan(0);
      for (const agent of emailAgents) {
        expect(agent.skills, `${team.slug}/${agent.slug}`).toEqual(expect.arrayContaining(["follow-up-cadence", "meeting-booking"]));
      }
      const tasks = team.files.filter((file) => file.kind === "task").map((file) => readFrontmatter(team, file.path));
      expect(tasks.filter((task) => task.slug === "daily-follow-ups"), `${team.slug} one follow-up routine`).toHaveLength(1);
      const followUps = tasks.find((task) => task.slug === "daily-follow-ups");
      expect(followUps, `${team.slug} daily-follow-ups`).toBeDefined();
      expect(emailAgents.map((agent) => agent.slug)).toContain(followUps!.assignee);
      expect(tasks.some((task) => task.slug === "sales-playbook"), `${team.slug} sales-playbook`).toBe(true);
    }
  });

  it("resolves every agent skill and reporting line inside the template", () => {
    const issues: string[] = [];
    for (const team of companyTeams) {
      const localSkillSlugs = new Set(
        team.files
          .filter((file) => file.kind === "skill")
          .map((file) => String(readFrontmatter(team, file.path).slug)),
      );
      const catalogSkillSlugs = new Set(
        team.requiredSkills
          .filter((skill) => skill.type === "catalog")
          .map((skill) => skill.ref.split("/").at(-1)),
      );
      for (const file of team.files.filter((entry) => entry.kind === "agent")) {
        const frontmatter = readFrontmatter(team, file.path);
        const reportsTo = frontmatter.reportsTo as string | null;
        if (reportsTo !== null && !team.agentSlugs.includes(reportsTo)) {
          issues.push(`${team.slug}/${frontmatter.slug} reportsTo ${reportsTo} is not in the team`);
        }
        for (const skill of (frontmatter.skills as string[]) ?? []) {
          if (!localSkillSlugs.has(skill) && !catalogSkillSlugs.has(skill)) {
            issues.push(`${team.slug}/${frontmatter.slug} skill ${skill} is not shipped or required`);
          }
        }
      }
      if (team.requiredSkills.some((skill) => !skill.resolved)) {
        issues.push(`${team.slug} has unresolved skills`);
      }
    }
    expect(issues).toEqual([]);
  });
});
