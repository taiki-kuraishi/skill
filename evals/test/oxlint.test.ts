import { describe, expect, it } from "bun:test";
import lint from "../ablation-api/oxlint.ts";

describe("ablation-api oxlint assertion", () => {
  it("agent が変えた TS ファイルを kstack の自作ルールで lint し、diagnostic を数える", async () => {
    // Arrange
    const files = {
      "src/sign.ts":
        'export const sign = (value: number) => {\n  if (value < 0) {\n    return "-";\n  } else {\n    return "+";\n  }\n};\n',
    };

    // Act
    const result = await lint("", { metadata: { files } });

    // Assert
    expect(result).toStrictEqual({ pass: false, score: 0.5, reason: "1 件: kstack(no-else)" });
  });
});
