import type { TestFile } from "@executor-js/test-policy";

export default {
  id: "local-app-live-source",
  kind: "surface",
  surfaces: ["local-api"],
  tests: {
    "compare-working-files": {
      title:
        "Working source reports live file differences and deploying different files warns without changing Git",
      verifies: [
        "http local GET /api/apps/:app/workspace",
        "http local POST /api/apps/:app/deploy",
      ],
    },
  },
} as const satisfies TestFile;
