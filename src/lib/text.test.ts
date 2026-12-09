import { describe, expect, it } from "vitest";
import { htmlToText } from "./text";

describe("htmlToText", () => {
  it("turns paragraphs into lines and decodes entities", () => {
    const html = '<p style="text-align: center">Tom &amp; Jerry</p><p>It&#39;s <strong>fine</strong> &lt;ok&gt;<br>Next</p><hr><h2>End</h2>';
    expect(htmlToText(html)).toBe("Tom & Jerry\nIt's fine <ok>\nNext\n\nEnd\n");
  });

  it("handles numeric hex entities and unknown names", () => {
    expect(htmlToText("<p>&#x2014; &bogus;</p>")).toBe("— &bogus;\n");
  });
});
