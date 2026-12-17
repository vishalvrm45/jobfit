import { describe, expect, it } from "vitest";
import { htmlToText, tokenize } from "@/lib/text";

describe("htmlToText", () => {
  it("keeps list and paragraph structure", () => {
    expect(htmlToText("<p>Hello&nbsp;world</p><ul><li>One</li><li>Two &amp; three</li></ul>")).toBe(
      "Hello world\n\n• One\n• Two & three",
    );
  });
  it("decodes entity-encoded HTML (Greenhouse style)", () => {
    expect(htmlToText("&lt;p&gt;Build &lt;strong&gt;apps&lt;/strong&gt;&lt;/p&gt;")).toBe("Build apps");
  });
  it("drops scripts and styles", () => {
    expect(htmlToText("<style>.a{}</style><script>alert(1)</script><p>ok</p>")).toBe("ok");
  });
});

describe("tokenize", () => {
  it("keeps tech terms intact", () => {
    expect(tokenize("Node.js, C++ and CI/CD")).toEqual(["node.js", "c++", "and", "ci/cd"]);
  });
});
