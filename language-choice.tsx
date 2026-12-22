// A language chosen: the common ones by name in the reader's own language, any other by its tag.
import { Input } from "@earendil-works/elanor-react";
import { ErrorLine, useMessages } from "@earendil-works/pi-roam/v1/web";
import { useMemo, useState } from "react";
import { Choice } from "./choice.tsx";
import { COMMON_LANGUAGES, languageName, languageTag, usualLanguage } from "./languages.ts";
import { messages } from "./messages.ts";
import { useTexts } from "./texts-language.ts";

/** The value of the choice that asks for a tag: no language's. */
const OTHER = "other";

export function LanguageChoice({
	label,
	value,
	onChange,
}: {
	readonly label: string;
	/** A tag as kept; `""` while one is being typed. */
	readonly value: string;
	readonly onChange: (tag: string) => void;
}) {
	const { t } = useMessages(messages);
	const texts = useTexts();
	const [typed, setTyped] = useState<string>();
	const [first] = useState(value);
	const options = useMemo(() => {
		// The one it opened with is offered too, however rare.
		const tags = [...new Set([...COMMON_LANGUAGES, ...(first === "" ? [] : [first])])];
		return tags
			.map((tag) => ({ value: tag, label: capital(languageName(tag, texts)) }))
			.sort((a, b) => a.label.localeCompare(b.label, texts));
	}, [first, texts]);
	return (
		<>
			<Choice
				label={label}
				onChange={(next) => {
					setTyped(next === OTHER ? "" : undefined);
					onChange(next === OTHER ? "" : next);
				}}
				options={[...options, { value: OTHER, label: t("otherLanguage") }]}
				value={typed === undefined ? value : OTHER}
			/>
			{typed === undefined ? null : (
				<>
					<Input
						aria-label={t("languageCode")}
						autoCapitalize="off"
						autoCorrect="off"
						autoFocus
						maxLength={35}
						onChange={(event) => {
							setTyped(event.currentTarget.value);
							onChange(languageTag(event.currentTarget.value) ?? "");
						}}
						placeholder={t("languageCodeHint")}
						spellCheck={false}
						value={typed}
					/>
					<ErrorLine
						text={typed.trim() !== "" && languageTag(typed) === undefined ? t("badLanguage", typed) : undefined}
					/>
				</>
			)}
		</>
	);
}

/** A name as it stands at the start of a line. */
function capital(name: string): string {
	return name.charAt(0).toLocaleUpperCase() + name.slice(1);
}

/** The language a library starts from while none is chosen: the one the person's device is in first. */
export function ownLanguage(): string {
	return usualLanguage(navigator.language);
}
