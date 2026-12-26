// Writes docs/tamil-labels.md: every word of the app that is shown in Tamil, beside its English, for a Tamil reader to check.
import { readFileSync, writeFileSync } from 'node:fs';

const source = readFileSync(new URL('../words.js', import.meta.url), 'utf8');
const list = source.slice(source.indexOf('const TAMIL = {') + 15, source.indexOf('\n  };'));
const other = {
  Play: 'ஒலிக்க, இயக்கு (Android)', Pause: 'இடைநிறுத்து (Android)', Back: 'முந்தைய ஸ்லோகம்', Begin: 'ஆரம்பிக்க', Choose: 'தேர்வுசெய்க (Android)',
  'What would you like to chant?': 'எதைப் பாராயணம் செய்ய விரும்புகிறீர்கள்?', Paper: 'வெளிர் நிறம்', Names: 'பெயர்கள்', Repeat: 'திரும்ப',
  'Śloka {n}': 'சுலோகம், ஸ்லோகம், ஶ்லோகம்', 'Pūjāgṛha': 'பூஜாக்ருஹம், பூசையறை', 'Keep offline': 'பதிவிறக்கு', 'Buttons and menus': 'பொத்தான் மொழி',
  'Study recording, synthesized with Vāgdhenu': 'It must stay clear that the voice is made by a computer.',
};
const rows = [];
let count = 0;
for (const line of list.split('\n')) {
  const heading = line.match(/^\s*\/\/ (.+)$/), word = line.match(/^\s*'(.+?)': '(.+)',$/);
  if (heading) rows.push('', '## ' + heading[1], '', '| English | Tamil | Other ways to say it | Your correction |', '|---|---|---|---|');
  if (word) { count++; rows.push('| ' + word[1] + ' | ' + word[2] + ' | ' + (other[word[1]] || '') + ' | |'); }
}
writeFileSync(new URL('../docs/tamil-labels.md', import.meta.url), `# Tamil words in the app, to check

${count} labels and short notes. They were drafted by Claude and **no Tamil reader has checked them yet**. On 25 December 2026 Claude compared the buttons with Android's own published Tamil, and gave them all one respectful form (தொடங்குக, not தொடங்கு). Please read them as a grandmother opening the app for the first time would.

- Write a better word in the last column, or say the line to change. Words are changed in \`words.js\`; then run \`node scripts/tamil_labels.mjs\`.
- The eight that matter most are on the first screen and the four large buttons: **What would you like to chant, Begin, Choose, Play, Pause, Back, Next, More**.
- {n}, {m} and {place} are filled in by the app. [Play] stands for that button's own name. {tap} is “தட்டுங்கள்” on a phone and “தேர்ந்தெடுத்து OK அழுத்துங்கள்” on TV.
- Scripture and meanings are not here. Meanings stay in their translator's own English.
${rows.join('\n')}
`);
console.log('docs/tamil-labels.md: ' + count + ' labels');
