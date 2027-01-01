// Safety hold labels. The database decides what is flagged
// (migration 031); the app only names the reason for the owner.
export type SafetyFlag =
  | "sexual_violence_threat"
  | "death_threat"
  | "slur_or_hate"
  | "severe_harassment";

export function safetyFlagLabel(flag: string | null | undefined): string {
  switch (flag) {
    case "sexual_violence_threat":
      return "Held: sexual violence threat";
    case "death_threat":
      return "Held: death threat";
    case "slur_or_hate":
      return "Held: slur or hate language";
    case "severe_harassment":
      return "Held: severe harassment";
    default:
      return "Held for your approval";
  }
}
