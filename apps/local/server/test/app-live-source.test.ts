import { expect } from "@effect/vitest";
import { localHost, tests } from "@executor-js/lab";
import { LocalAppManagementApi, LocalFrameworkApi } from "@executor-js/local-server/app-management";
import { Effect } from "effect";
import declarations from "./app-live-source.verifies.ts";

tests(declarations, {
  "compare-working-files": () =>
    Effect.gen(function* () {
      const host = yield* localHost;
      const { appManagement: api } = yield* host.api(LocalAppManagementApi);
      const { framework } = yield* host.api(LocalFrameworkApi);
      const { version } = yield* framework.release({ params: {} });
      const files = (label: string) =>
        [
          {
            path: "index.ts",
            content: `import { defineApp, router } from "apps";\nexport default defineApp({}, { tools: router({}) });\n// ${label}\n`,
          },
          {
            path: "package.json",
            content: JSON.stringify({
              name: "notes",
              type: "module",
              dependencies: { apps: version },
            }),
          },
        ] as const;
      const app = yield* api.create({
        params: {},
        payload: { name: "Notes", files: files("saved") },
      });
      const params = { app: app.id };
      const initial = yield* api.source({ params });
      expect(initial.live).toBeNull();
      const commit = initial.revision.commit;
      const warning = expect.objectContaining({ code: "WorkingSourceOutOfSync" });

      const [entry, manifest] = files("saved");
      const image = { path: "ui/public/image.bin", encoding: "base64", content: "/wA=" } as const;
      const withImage = yield* api.create({
        params: {},
        payload: { name: "Images", files: [entry, manifest, image] },
      });
      const images = { app: withImage.id };
      const first = yield* api.deploy({
        params: images,
        payload: { files: [entry, manifest, { ...image, content: "/wE=" }] },
      });
      expect(first.warnings).toContainEqual(warning);
      expect(first.app.repository).toBeNull();
      expect((yield* api.source({ params: images })).live?.current).toBe(false);
      const identical = yield* api.deploy({
        params: images,
        payload: { files: [entry, manifest, image] },
      });
      expect(identical.warnings ?? []).not.toContainEqual(warning);
      expect((yield* api.source({ params: images })).live?.current).toBe(true);

      const same = yield* api.deploy({ params, payload: { files: [manifest, entry] } });
      expect(same.warnings ?? []).not.toContainEqual(warning);
      expect((yield* api.source({ params })).live).toEqual({
        version: same.version.id,
        sourceCommit: null,
        current: true,
      });

      const changed = yield* api.deploy({ params, payload: { files: files("live") } });
      expect(changed.warnings).toContainEqual(warning);
      const working = yield* api.source({ params });
      expect(working.live).toEqual({
        version: changed.version.id,
        sourceCommit: null,
        current: false,
      });
      expect(working.revision).toEqual(initial.revision);
      expect(working.files).toEqual(initial.files);

      const restored = yield* api.deploy({ params, payload: { commit } });
      expect(restored.warnings ?? []).not.toContainEqual(warning);
      const live = { version: restored.version.id, sourceCommit: commit };
      expect((yield* api.source({ params })).live).toEqual({ ...live, current: true });
      const pending = yield* api.commit({
        params,
        payload: { expected: commit, files: files("pending"), message: "Pending change" },
      });
      expect((yield* api.source({ params })).live).toEqual({ ...live, current: false });
      yield* api.commit({
        params,
        payload: {
          expected: pending.revision.commit,
          files: initial.files,
          message: "Revert pending change",
        },
      });
      expect((yield* api.source({ params })).live).toEqual({ ...live, current: true });
    }),
});
