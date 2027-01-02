import assert from "node:assert/strict";
import test from "node:test";
import {formatArticleDate} from "../src/lib/articleDate.ts";

test("ビルド環境のタイムゾーンにかかわらず、公開日時を日本時間で表示する", t => {
    const original = process.env.TZ;
    t.after(() => {
        if (original === undefined) delete process.env.TZ;
        else process.env.TZ = original;
    });

    for (const zone of ["UTC", "Asia/Tokyo", "America/Los_Angeles"]) {
        process.env.TZ = zone;
        const expected = {
            iso: "2026-12-31T15:00:00.000Z",
            date: "2027-01-01",
            dateTime: "2027-01-01 00:00",
        };
        assert.deepEqual(formatArticleDate("2027-01-01T00:00:00+09:00"), expected);
        assert.deepEqual(formatArticleDate("2026-12-31T15:00:00Z"), expected);
        assert.equal(formatArticleDate("2026-12-31T14:59:59Z").dateTime, "2026-12-31 23:59");
    }
});

test("下書きの空欄や不正な公開日時は変換しない", () => {
    assert.equal(formatArticleDate(""), undefined);
    assert.equal(formatArticleDate("invalid"), undefined);
});
