// Two icons the page's own set lacks: Google's Material Symbols "content_copy" and "toc" (Apache-2.0), drawn as the
// others are.

function icon(path: string) {
	return function Icon() {
		return (
			<svg aria-hidden="true" fill="currentColor" height="1em" viewBox="0 -960 960 960" width="1em">
				<path d={path} />
			</svg>
		);
	};
}

export const CopyIcon = icon(
	"M360-240q-29.7 0-50.85-21.15Q288-282.3 288-312v-480q0-29.7 21.15-50.85Q330.3-864 360-864h384q29.7 0 50.85 21.15Q816-821.7 816-792v480q0 29.7-21.15 50.85Q773.7-240 744-240H360Zm0-72h384v-480H360v480ZM216-96q-29.7 0-50.85-21.15Q144-138.3 144-168v-552h72v552h456v72H216Zm144-216v-480 480Z",
);

export const ContentsIcon = icon(
	"M144-288v-72h528v72H144Zm0-156v-72h528v72H144Zm0-156v-72h528v72H144Zm635.5 312q-14.5 0-25-10.35T744-324q0-14 10.35-25T780-360q14 0 25 11t11 25.5q0 14.5-11 25T779.5-288Zm0-156q-14.5 0-25-10.35T744-480q0-14 10.35-25T780-516q14 0 25 11t11 25.5q0 14.5-11 25T779.5-444Zm0-156q-14.5 0-25-10.35T744-636q0-14 10.35-25T780-672q14 0 25 11t11 25.5q0 14.5-11 25T779.5-600Z",
);
