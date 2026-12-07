import { describe, expect, test } from "vitest";
import { parseCourierResult } from "../lib/excel/courierResult";
import { matchTrackingNumbers } from "../lib/excel/tracking";
import type { ExcelValue, TableData } from "../lib/excel/workbook";

const HANJIN_TOP = [
  "순번", "합포", "운송장번호",
  "보내는분", "", "",
  "받는분", "", "", "", "", "", "",
  "품목명",
];
const HANJIN_SUB = [
  "", "", "",
  "이름", "연락처", "주소",
  "이름", "연락처", "안심번호", "담당자", "휴대폰번호", "우편번호", "주소",
  "",
];

function hanjinRow(name: string, tracking: string, address: string, item: string): ExcelValue[] {
  return [
    "1", "", tracking,
    "보내는곳", "0000000****", "보내는 주소",
    name, "01000000****", "05000000****", "", "01000000****", "12345", address,
    item,
  ];
}

function hanjinSheet(rows: ExcelValue[][]) {
  return { sheetName: "상세내역", rows: [HANJIN_TOP, HANJIN_SUB, ...rows] };
}

function sales(rows: [string, string, string][]): TableData {
  return {
    sheetName: "Sheet1",
    headers: ["주문고유번호", "판매사이트명", "결제일", "판매사이트 주문번호", "수령자명", "배송지주소", "주문선택사항"],
    rows: rows.map(([name, address, item], index) => [index + 1, "쿠팡(신)", "2026-11-30", 100 + index, name, address, item]),
  };
}

describe("courier result file", () => {
  test("recognises a CJ result file by its single header row", () => {
    const parsed = parseCourierResult({
      sheetName: "Sheet1",
      rows: [
        ["No", "받는분", "받는분주소", "운송장번호"],
        ["1", "고객A", "서울 강북구 수유동", "1000-0001-0001"],
      ],
    });

    expect(parsed.courier).toBe("cj");
    expect(parsed.table.rows).toHaveLength(1);
  });

  test("recognises a Hanjin file and joins its two header rows", () => {
    const parsed = parseCourierResult(
      hanjinSheet([hanjinRow("고객A", "463800000001", "서울특별시 강북구 인수봉로 1 ****", "상품A 1kg")]),
    );

    expect(parsed.courier).toBe("hanjin");
    expect(parsed.table.headers).toContain("받는분");
    expect(parsed.table.headers).toContain("받는분주소");
    expect(parsed.table.headers).toContain("보내는분 이름");
    expect(parsed.table.headers).toContain("받는분 우편번호");
    expect(parsed.table.rows[0][parsed.table.headers.indexOf("받는분")]).toBe("고객A");
  });

  test("asks for the bundled version when a Hanjin per-box file is uploaded", () => {
    const sheet = hanjinSheet([]);
    sheet.rows[0] = [...HANJIN_TOP, "내품명1"];
    sheet.rows[1] = [...HANJIN_SUB, ""];

    expect(() => parseCourierResult(sheet)).toThrow("합배송을 모두 표기한 버전");
  });

  test("rejects a file from neither courier", () => {
    expect(() =>
      parseCourierResult({ sheetName: "Sheet1", rows: [["수령자명", "배송지주소"]] }),
    ).toThrow("운송장 결과 파일이 아닙니다");
  });
});

describe("hanjin matching", () => {
  test("matches by name and item and keeps the 12-digit tracking number", () => {
    const { table } = parseCourierResult(
      hanjinSheet([
        hanjinRow("고객A", "463800000001", "서울특별시 강북구 인수봉로 1 ****", "상품A 1kg"),
        hanjinRow("고객A", "463800000001", "서울특별시 강북구 인수봉로 1 ****", "상품B 2kg"),
        hanjinRow("고객B", "463800000002", "경기도 고양시 강송로 2 ****", "상품A 1kg"),
      ]),
    );
    const { result, report } = matchTrackingNumbers(
      table,
      sales([
        ["고객A", "서울 강북구 인수봉로 1 101호", "상품A 1kg"],
        ["고객A", "서울 강북구 인수봉로 1 101호", "상품B 2kg"],
        ["고객B", "경기 고양시 일산동구 강송로 2", "상품A 1kg"],
      ]),
      "hanjin",
    );

    expect(report.ok).toBe(true);
    expect(result.rows.map((row) => row[4])).toEqual([
      "463800000001",
      "463800000001",
      "463800000002",
    ]);
  });

  test("tells same-name customers apart by item before looking at addresses", () => {
    const { table } = parseCourierResult(
      hanjinSheet([
        hanjinRow("동명이인", "463800000001", "경기도 고양시 강송로 1 ****", "상품A 1kg"),
        hanjinRow("동명이인", "463800000002", "서울특별시 강북구 인수봉로 2 ****", "상품B 2kg"),
      ]),
    );
    const { result, report } = matchTrackingNumbers(
      table,
      sales([
        ["동명이인", "서울 강북구 인수봉로 2", "상품B 2kg"],
        ["동명이인", "경기 고양시 강송로 1", "상품A 1kg"],
      ]),
      "hanjin",
    );

    expect(report.ok).toBe(true);
    expect(report.addressResolvedNames).toEqual(["동명이인"]);
    expect(result.rows.map((row) => row[4])).toEqual(["463800000002", "463800000001"]);
  });

  test("uses a lenient address check when name and item are both the same", () => {
    const { table } = parseCourierResult(
      hanjinSheet([
        hanjinRow("동명이인", "463800000001", "강원특별자치도 원주시 단구로 1 ****", "상품A 1kg"),
        hanjinRow("동명이인", "463800000002", "경기도 부천시 원미구 길주로 2 ****", "상품A 1kg"),
      ]),
    );
    const { result, report } = matchTrackingNumbers(
      table,
      sales([
        ["동명이인", "경기 부천시 길주로 2 101동", "상품A 1kg"],
        ["동명이인", "강원도 원주시 단구로 1", "상품A 1kg"],
      ]),
      "hanjin",
    );

    expect(report.ok).toBe(true);
    expect(result.rows.map((row) => row[4])).toEqual(["463800000002", "463800000001"]);
  });

  test("blocks a row whose item is not in the Hanjin file", () => {
    const { table } = parseCourierResult(
      hanjinSheet([hanjinRow("고객A", "463800000001", "서울특별시 강북구 인수봉로 1 ****", "상품A 1kg")]),
    );
    const { comparison, report } = matchTrackingNumbers(
      table,
      sales([["고객A", "서울 강북구 인수봉로 1", "상품C 3kg"]]),
      "hanjin",
    );

    expect(report.ok).toBe(false);
    expect(report.itemMismatchNames).toEqual(["고객A"]);
    expect(comparison.rows[0][2]).toBe("품목 불일치");
  });

  test("removes the dot added to one-character names in Hanjin files too", () => {
    const { table } = parseCourierResult(
      hanjinSheet([hanjinRow("집.", "463800000001", "서울특별시 강북구 인수봉로 1 ****", "상품A 1kg")]),
    );
    const { report } = matchTrackingNumbers(
      table,
      sales([["집", "서울 강북구 인수봉로 1", "상품A 1kg"]]),
      "hanjin",
    );

    expect(report.ok).toBe(true);
    expect(report.dotRemovedNames).toEqual(["집"]);
  });

  test("matches a long name that Hanjin cut at 29 bytes", () => {
    const longName = "경기도성남시중원구희망로344번길38-12 1층";
    const { table } = parseCourierResult(
      hanjinSheet([
        hanjinRow(longName.slice(0, 16), "463800000001", "경기도 성남시 희망로 344 ****", "상품A 1kg"),
        hanjinRow("고객B", "463800000002", "서울특별시 강북구 인수봉로 2 ****", "상품A 1kg"),
      ]),
    );
    const { result, report } = matchTrackingNumbers(
      table,
      sales([
        [longName, "경기 성남시 희망로 344", "상품A 1kg"],
        ["고객B", "서울 강북구 인수봉로 2", "상품A 1kg"],
      ]),
      "hanjin",
    );

    expect(report.ok).toBe(true);
    expect(report.truncatedNames).toEqual([longName]);
    expect(result.rows.map((row) => row[4])).toEqual(["463800000001", "463800000002"]);
  });

  test("matches long names cut at different lengths by byte count", () => {
    const digitNext = "경기 이천시 신원로6-30 신지@101-404";
    const hangulNext = "인천부평구마장로450번길10~24세종원룸202호3~5";
    const { table } = parseCourierResult(
      hanjinSheet([
        hanjinRow(digitNext.slice(0, 19), "463800000001", "경기도 이천시 신원로 6 ****", "소갈비 2kg"),
        hanjinRow(hangulNext.slice(0, 18), "463800000002", "인천광역시 부평구 마장로 450 ****", "한돈 잡육 1kg"),
      ]),
    );
    const { result, report } = matchTrackingNumbers(
      table,
      sales([
        [digitNext, "경기 이천시 신원로 6-30", "소갈비 2kg"],
        [hangulNext, "인천 부평구 마장로450번길 10", "한돈 잡육 1kg"],
      ]),
      "hanjin",
    );

    expect(report.ok).toBe(true);
    expect(report.truncatedNames).toEqual([digitNext, hangulNext]);
    expect(result.rows.map((row) => row[4])).toEqual(["463800000001", "463800000002"]);
  });

  test("does not treat a short name as cut off", () => {
    const { table } = parseCourierResult(
      hanjinSheet([hanjinRow("고객", "463800000001", "서울특별시 강북구 인수봉로 1 ****", "상품A 1kg")]),
    );
    const { report } = matchTrackingNumbers(
      table,
      sales([["고객이름이아주아주아주아주아주아주긴사람", "서울 강북구 인수봉로 1", "상품A 1kg"]]),
      "hanjin",
    );

    expect(report.ok).toBe(false);
    expect(report.truncatedNames).toEqual([]);
  });

  test("does not guess when two long names share the cut part", () => {
    const first = "경기도성남시중원구희망로344번길38-12 1층";
    const second = "경기도성남시중원구희망로344번길38-12 2층";
    const { table } = parseCourierResult(
      hanjinSheet([hanjinRow(first.slice(0, 16), "463800000001", "경기도 성남시 희망로 344 ****", "상품A 1kg")]),
    );
    const { comparison, report } = matchTrackingNumbers(
      table,
      sales([
        [first, "경기 성남시 희망로 344", "상품A 1kg"],
        [second, "경기 성남시 희망로 344", "상품A 1kg"],
      ]),
      "hanjin",
    );

    expect(report.ok).toBe(false);
    expect(report.truncatedNames).toEqual([]);
    expect(comparison.rows.map((row) => row[2])).toEqual(["미매칭", "미매칭"]);
  });

  test("reports a missing name as unmatched, not as an item mismatch", () => {
    const { table } = parseCourierResult(
      hanjinSheet([hanjinRow("고객A", "463800000001", "서울특별시 강북구 인수봉로 1 ****", "상품A 1kg")]),
    );
    const { comparison, report } = matchTrackingNumbers(
      table,
      sales([["고객C", "서울 강북구 인수봉로 1", "상품A 1kg"]]),
      "hanjin",
    );

    expect(report.itemMismatchNames).toEqual([]);
    expect(report.unmatchedNames).toEqual(["고객C"]);
    expect(comparison.rows[0][2]).toBe("미매칭");
  });
});
