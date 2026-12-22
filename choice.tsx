// A value chosen from a list, as the sheets ask for one.
import { Dropdown } from "@earendil-works/elanor-react";

/** One of `options`, chosen from a list named `label`. */
export function Choice({
	label,
	value,
	options,
	onChange,
}: {
	readonly label: string;
	readonly value: string;
	readonly options: readonly { readonly value: string; readonly label: string }[];
	readonly onChange: (value: string) => void;
}) {
	return (
		<Dropdown.Root
			items={options}
			onValueChange={(next) => {
				if (next !== null) onChange(next);
			}}
			value={value}
		>
			<Dropdown.Trigger aria-label={label}>
				<Dropdown.Value />
				<Dropdown.Icon />
			</Dropdown.Trigger>
			<Dropdown.Portal>
				<Dropdown.Positioner>
					<Dropdown.Popup>
						<Dropdown.List>
							{options.map((option) => (
								<Dropdown.Item key={option.value} value={option.value}>
									<Dropdown.ItemText>{option.label}</Dropdown.ItemText>
									<Dropdown.ItemIndicator />
								</Dropdown.Item>
							))}
						</Dropdown.List>
					</Dropdown.Popup>
				</Dropdown.Positioner>
			</Dropdown.Portal>
		</Dropdown.Root>
	);
}
