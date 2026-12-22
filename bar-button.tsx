// An icon button of the reader's bars, named by its tooltip: as tall as a finger needs on a phone.
import { IconButton, type IconButtonProps, Tooltip } from "@earendil-works/elanor-react";
import { useNarrowViewport } from "@earendil-works/pi-roam/v1/web";

/** `tip`: what the tooltip says where it is more than the name; `plain`: no tooltip (a menu's trigger says itself). */
export function BarButton({
	label,
	tip = label,
	plain = false,
	...rest
}: Omit<IconButtonProps, "aria-label" | "density"> & {
	readonly label: string;
	readonly tip?: string;
	readonly plain?: boolean;
}) {
	const narrow = useNarrowViewport();
	const button = <IconButton aria-label={label} density="default" {...rest} />;
	// A finger rests on nothing: no tooltip there.
	if (plain || narrow) return button;
	const { children, ...own } = rest;
	return (
		<Tooltip.Root>
			<Tooltip.Trigger render={<IconButton aria-label={label} density="default" {...own} />}>
				{children}
			</Tooltip.Trigger>
			<Tooltip.Portal>
				<Tooltip.Positioner>
					<Tooltip.Popup>{tip}</Tooltip.Popup>
				</Tooltip.Positioner>
			</Tooltip.Portal>
		</Tooltip.Root>
	);
}
