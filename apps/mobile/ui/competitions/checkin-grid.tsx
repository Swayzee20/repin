import { StyleSheet, View } from "react-native";

import {
  checkInCellState,
  checkInGridLayout,
  type CheckInCellState,
} from "../../lib/checkin-state";
import { checkInGrid, colors } from "../theme";

export function CheckInGridStrip({
  dates,
  doneDates,
  finished,
  today,
  width,
}: {
  dates: readonly string[];
  doneDates: ReadonlySet<string>;
  finished: boolean;
  today: string;
  width: number;
}) {
  const length = dates.length;
  const layout = checkInGridLayout(width, length);
  const rows: string[][] = [];
  for (let row = 0; row < layout.rows; row += 1) {
    rows.push(dates.slice(row * layout.cellsPerRow, (row + 1) * layout.cellsPerRow));
  }
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {rows.map((rowDates, rowIndex) => (
        <View
          key={`row-${rowIndex}`}
          style={[
            styles.strip,
            rowIndex > 0 ? { marginTop: checkInGrid.wrapRowGap } : null,
          ]}
        >
          {rowDates.map((date, index) => (
            <CheckInGridCell
              key={date}
              gapAfter={index < rowDates.length - 1 ? layout.gap : 0}
              state={checkInCellState({ date, doneDates, finished, today })}
              width={layout.cellWidth}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

export function CheckInGridCell({
  gapAfter,
  state,
  width,
}: {
  gapAfter: number;
  state: CheckInCellState;
  width: number;
}) {
  const fill = state === "done"
    ? colors.brand
    : state === "missed"
      ? colors.selection
      : colors.surface;
  const borderWidth = state === "today"
    ? checkInGrid.todayBorder
    : state === "upcoming"
      ? checkInGrid.toComeBorder
      : 0;
  const borderColor = state === "today" ? colors.brand : colors.borderStrong;
  return (
    <View
      style={{
        backgroundColor: fill,
        borderColor,
        borderRadius: checkInGrid.radius,
        borderWidth,
        height: checkInGrid.cellHeight,
        marginRight: gapAfter,
        width,
      }}
    />
  );
}

export function CheckInLegendSwatch({ state }: { state: CheckInCellState }) {
  return (
    <CheckInGridCell
      gapAfter={0}
      state={state}
      width={checkInGrid.legendSwatch}
    />
  );
}

const styles = StyleSheet.create({
  strip: {
    flexDirection: "row",
    alignItems: "center",
  },
});
