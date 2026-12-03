/* =====================================================================
   Random Me — settings.  THIS IS THE ONLY FILE YOU NEED TO EDIT.

   1. Edit the values below and save.
   2. Refresh the page in your browser (F5).

   Tips
   - Keep the commas and the quotes ("...") exactly as they are.
     A missing comma or quote is the most common reason the page shows
     "config.js needs a fix" — the page tells you what to correct.
   - Names can be in Thai, English or a mix of both.
   - Names must be unique inside a team, team names must be unique.
   ===================================================================== */
window.APP_CONFIG = {

  /* Big heading at the top of the page (also the browser tab title). */
  title: "Weekly report order",

  /* Small line above the title. Optional — delete the line, or use "", for none. */
  subtitle: "Product team sync",

  /* Company (CI) colours. Everything on screen is derived from these.
     Use hex codes: "#RRGGBB" or "#RGB".
       primary    required. Your brand colour: the Shuffle button, the first
                  team's number and the focus outline.
       secondary  optional. Text and rule colour (a dark colour). Default "#15171A".
       background optional. Page background (a light colour). Default "#F4F1EA".
     Text on top of the primary colour switches between white and dark
     automatically, and colours that would be hard to read are adjusted. */
  /* How the result is revealed:
       "board"      everything flips, then settles left to right
       "countdown"  last team first; the very first speaker lands last
       "scatter"    cells settle in a random order; team 01 lands last
       "mix"        a different one each time (default)
     Press Space or click during the reveal to skip to the end. */
  reveal: "mix",

  theme: {
    primary: "#D6401A",
    secondary: "#15171A",
    background: "#F4F1EA",
  },

  /* Teams, in any order (they are shuffled anyway). Each team has:
       name     the team name. Leave it empty ("") or delete the line to show
                today's date instead, e.g. 03-Dec-2026.
       members  the list of people
       lead     optional. The team lead: always speaks LAST in their team,
                however the rest are shuffled. They get a subtle tint on their
                row. The lead may be listed in `members` or not (it is the
                same person either way). Delete the line for no lead. If the
                lead is marked absent, the team just has no lead that round.
       first    optional. Someone who always speaks FIRST in their team
                (e.g. the person who opens the meeting). Like `lead`, they may
                be in `members` or not; if marked absent, the rest is shuffled
                as usual. Can't be the same person as `lead`.
       color    optional "#RRGGBB" for the team's little colour bar; if left
                out, a colour is picked automatically. */
  teams: [
    {
      name: "Frontend",
      lead: "สมชาย",
      members: [
        "สมชาย", "Emily Carter", "อนันต์", "ณัฐวุฒิ ศรีสุวรรณวงศ์ชัยกุล",
        "Priya Raman", "ธีรเดช", "กมลวรรณ", "Lucas Moreau", "อรอุมา",
        "วีระยุทธ", "Hana Sato", "ภาณุพงศ์", "ศิริพร", "Tom Nguyen",
      ],
    },
    {
      name: "Backend",
      lead: "Daniel Okafor",
      members: [
        "ปิยะ", "วรรณา", "Daniel Okafor", "สุนิสา",
        "ธนากร", "Marta Kowalska", "นภัสสร", "วิชัย",
      ],
    },
    {
      name: "Design & Research",
      lead: "Sofia Lindqvist",
      members: ["มาลี", "Sofia Lindqvist", "ศุภชัย", "รัตนา", "Arjun Mehta", "สุดารัตน์"],
    },
  ],
};
