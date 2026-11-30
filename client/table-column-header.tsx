import { useEffect, useMemo, useRef } from "react";
import { PanResponder, Text, View } from "react-native";
import { Icon } from "@getpaseo/plugin/client/ui";
import { useTranslation, type PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { clampTableColumnWidth } from "../shared/json-table";
import { bindTableColumnGrip } from "./web";
import { messages } from "./messages";

type Props = { label: string; width: number; theme: PluginWorkspacePanelProps["theme"]; onResize(width: number): void };

export function TableColumnHeader({ label, width, theme, onResize }: Props) {
  const { t } = useTranslation(messages);
  const grip = useRef<View>(null);
  const initialWidth = useRef(width);
  const currentWidth = useRef(width); currentWidth.current = width;
  const resize = useRef(onResize); resize.current = onResize;
  useEffect(() => bindTableColumnGrip(grip.current, (direction) => resize.current(clampTableColumnWidth(currentWidth.current + direction * 20))), []);
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: () => { initialWidth.current = currentWidth.current; },
    onPanResponderMove: (_, gesture) => resize.current(clampTableColumnWidth(initialWidth.current + gesture.dx)),
    onPanResponderTerminationRequest: () => false,
  }), []);
  return <View style={{ width, height: 32, flexDirection: "row", alignItems: "center", borderRightWidth: 1, borderRightColor: theme.colors.border }}>
    <Text numberOfLines={1} accessibilityLabel={label} style={{ flex: 1, paddingLeft: 10, color: theme.colors.foreground, fontSize: 12, fontWeight: "500" }}>{label}</Text>
    <View ref={grip} {...pan.panHandlers} focusable hitSlop={4} accessible accessibilityRole="adjustable" accessibilityLabel={t("resizeColumn", { column: label })}
      accessibilityValue={{ min: 64, max: 640, now: width }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(event) => onResize(clampTableColumnWidth(width + (event.nativeEvent.actionName === "increment" ? 20 : -20)))}
      style={{ width: 20, height: 32, outlineOffset: -2, alignItems: "center", justifyContent: "center" }}>
      <Icon name="GripVertical" size={10} color={theme.colors.foregroundMuted} />
    </View>
  </View>;
}
