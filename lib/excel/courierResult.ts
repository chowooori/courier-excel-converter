import {
  ExcelFormatError,
  readSheetRows,
  tableFromRows,
  valueText,
  type SheetRows,
  type TableData,
} from "./workbook";
import {
  SHIPMENT_ADDRESS_COLUMN,
  SHIPMENT_NAME_COLUMN,
  SHIPMENT_TRACKING_COLUMN,
  type CourierName,
} from "./tracking";

export const COURIER_LABELS: Record<CourierName, string> = {
  cj: "CJ대한통운",
  hanjin: "한진택배",
};

export interface CourierResult {
  courier: CourierName;
  table: TableData;
}

/** 한진은 "받는분" 아래에 "이름"·"주소"가 한 줄 더 있다. 매칭에 쓰는 열만 CJ와 같은 이름으로 맞춘다. */
const HANJIN_HEADER_RENAMES: Record<string, string> = {
  "받는분 이름": SHIPMENT_NAME_COLUMN,
  "받는분 주소": SHIPMENT_ADDRESS_COLUMN,
};

function hanjinHeaders(top: string[], sub: string[]): string[] {
  let group = "";
  return top.map((title, index) => {
    if (title) group = title;
    const name = sub[index] ? `${group} ${sub[index]}` : title;
    return HANJIN_HEADER_RENAMES[name] ?? name;
  });
}

/** 운송장 결과 파일의 제목 줄을 보고 CJ인지 한진인지 알아낸다. */
export function parseCourierResult(sheet: SheetRows): CourierResult {
  const [first = [], second = []] = sheet.rows;
  const top = first.map((value) => valueText(value));
  const sub = second.map((value) => valueText(value));

  if (
    top.includes(SHIPMENT_NAME_COLUMN) &&
    top.includes(SHIPMENT_TRACKING_COLUMN) &&
    top.includes(SHIPMENT_ADDRESS_COLUMN)
  ) {
    return { courier: "cj", table: tableFromRows(sheet) };
  }

  if (
    top.includes(SHIPMENT_TRACKING_COLUMN) &&
    top.includes("받는분") &&
    sub.includes("이름")
  ) {
    if (top.includes("내품명1")) {
      throw new ExcelFormatError(
        "한진 운송장 결과 파일을 합배송을 모두 표기한 버전으로 다시 받아 주세요. 지금 파일은 박스마다 한 줄인 버전입니다.",
      );
    }
    return {
      courier: "hanjin",
      table: tableFromRows({
        sheetName: sheet.sheetName,
        rows: [hanjinHeaders(top, sub), ...sheet.rows.slice(2)],
      }),
    };
  }

  throw new ExcelFormatError(
    "CJ대한통운 또는 한진택배의 운송장 결과 파일이 아닙니다. 택배사에서 받은 파일을 올려 주세요.",
  );
}

export async function readCourierResultFile(file: File): Promise<CourierResult> {
  return parseCourierResult(await readSheetRows(file));
}
