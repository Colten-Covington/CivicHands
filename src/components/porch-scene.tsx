// A decorative Gulf Coast streetscape. Shared shapes keep the drawing small
// and the moving layers independent of the text and links alongside it.
export function PorchScene() {
  return (
    <svg className="porch-scene" viewBox="0 0 540 232" aria-hidden="true"
      stroke="currentColor" fill="none" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round">
      <defs>
        <g id="porch-oak">
          <path fill="#71a181" d="M-35 54C-65 52-60 21-39 19C-42 1-22-11-7-7C8-30 38-18 38 5C67 5 77 43 53 53C37 61 23 57 15 52Q-9 64-35 54Z"/>
          <path d="M0 99V19M0 67 -32 36M0 52 29 24M0 40 -14 23M16 36V20M-15 52H-28"/>
        </g>
        <g id="porch-window" fill="#ffcf56">
          <path d="M0 0h17v25H0zM0 12h17M8.5 0v25"/>
        </g>
        <g id="porch-birds">
          <path d="M0 5Q11 2 16 10Q19 1 31 0M38 17Q45 15 49 21Q52 13 59 14"/>
        </g>
      </defs>
      <g className="porch-sun" stroke="#ca4e24">
        <circle cx="314" cy="110" r="54" fill="#ffcf56" stroke="none"/>
        <path d="M314 41V24M288 46 283 33M265 61 251 47M340 46 345 33M363 61 372 51M378 84 395 77M245 110H224M250 84 238 79"/>
      </g>
      <use className="porch-flight" href="#porch-birds" x="90" y="35"/>
      <path fill="#aed2ac" stroke="none" d="M14 186Q59 114 145 163Q205 135 266 150Q366 107 523 174L513 195H28Z"/>
      <use href="#porch-oak" transform="translate(354 119) scale(.68)"/>
      <g>
        <path d="M399 180 412 79H452L465 180M421 180 424 82M443 180 440 82M409 105H455M404 145H460M408 107 459 145M455 107 404 145"/>
        <path fill="#fff9e7" d="M390 46 432 30 474 46V75L454 89H410L390 75Z"/>
        <path fill="#d76134" d="M387 46 432 29 477 46ZM432 29V19"/>
        <path d="M390 75H474"/>
        <text x="432" y="65" textAnchor="middle" fontWeight="900" fontSize="12" letterSpacing=".4" stroke="none" fill="currentColor">HITCHCOCK</text>
      </g>
      <use href="#porch-oak" transform="translate(485 137) scale(.63)"/>
      <use href="#porch-oak" transform="translate(73 98) scale(.93)"/>
      <path fill="#fff9e7" d="M126 190V109L180 66H265L302 114V190Z"/>
      <path fill="#d76134" d="M112 115 179 58H272L318 115H242L179 71L126 115Z"/>
      <circle cx="180" cy="98" r="9" fill="#ffcf56"/>
      <use href="#porch-window" x="138" y="138"/>
      <use href="#porch-window" x="208" y="138"/>
      <use href="#porch-window" x="263" y="138"/>
      <path fill="#397254" d="M169 190V139Q181 128 193 139V190"/>
      <path d="M128 166H162M201 166H301M128 176H162M201 176H301M162 130V190M201 130V190M242 130V190"/>
      <path fill="#71a181" d="M108 130 122 114H303L316 130Z"/>
      <path fill="#397254" d="M10 194Q6 167 31 174Q40 150 60 166Q88 137 102 170Q126 164 130 185Q143 169 154 194ZM266 194Q263 172 283 176Q291 153 316 166Q325 143 349 160Q388 137 394 176Q418 169 417 194ZM449 194Q446 162 471 173Q492 151 506 173Q527 157 531 194Z"/>
      <path className="porch-street" pathLength="1" d="M4 194H536M480 205H395M370 205H200M171 205H54M130 216H246"/>
    </svg>
  );
}
