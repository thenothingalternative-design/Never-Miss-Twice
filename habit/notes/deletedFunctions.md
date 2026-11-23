/*
const config: Config = {
    name:'Read', time: '08:00', start: "2026-11-02", rest: [0, 1, 2], full: "10 pages", tiny: "1 page", micro: "1 sentence", level: 'tiny'
}
const logs: Logs = { 
    ['2026-11-01']: {status: 'full', energy: 1, reason: "motivated"}, 
    ['2026-11-02']: {status: 'tiny', energy: 0, }, 
    ['2026-11-03']: {status: 'micro', energy: 1, reason: "unmotivated"}, 
    ['2026-11-04']: {energy: 2}
}*/

/*
console.log(logs['2026-11-01']?.status); 
console.log(logs['2026-11-01']?.status === 'full'); 
console.log(logs['2026-11-02']?.status === 'full'); 
const simpleScore = (logs: Logs): number => { 
    const dates = Object.keys(logs); 

    const totalScore = dates.reduce((sum, date)=> {
        const status = logs[date]?.status; 
        if (status === undefined) 
            return sum; 
        else 
            return sum + baseWeight(status)
    }, 0); 

    const totalDays = (dates.filter(date => logs[date]?.status !== 'pause')).length;
    if (totalDays === 0) {
        return 0; 
    } else {
        const score = totalScore / totalDays; 
        return score; 
    }
}
    //console.log(simpleScore(logs));

*/
/*
const updated = setEntry(logs, '2026-11-05', { status: 'full' });
console.log(Object.keys(logs).length);      // 4
console.log(Object.keys(updated).length);   // 5
function setEntry(logs: Logs, key: string, entry: Entry): Logs { 
    const logs1: Logs = {
        ...logs, [key]: entry 
    } 
    return logs1; 
}
*/ 
/*
const p = patchEntry(logs, '2026-11-02', { reason: 'tired' });
console.log(p['2026-11-02']);   // { status: 'tiny', energy: 0, reason: 'tired' }
console.log(logs['2026-11-02']);   // original has no reason
const q = patchEntry(logs, '2026-11-09', { status: 'miss' });
console.log(q['2026-11-09']);   // { status: 'miss' } 

function wait(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms)); 
}
*/
/*
async function main() { 
    const fakeloaded = await loadLogs(); 
    console.log(fakeloaded); 
    await saveLogs(logs); 
    const realloaded = await loadLogs(); 
    console.log(realloaded); 
}
main(); 
*/
/*
function EnergyPicker({value, onPick}: EnergyPickerProps) {
    <View> 
        <Button title="Level 0" onPress={() => onPick(0)} /> 
        <Button title="Level 1" onPress={() => onPick(1)} /> 
        <Button title="Level 2" onPress={() => onPick(2)} /> 
    </View>
}
*/
/* 
example COMPONENT (Returns JSX/HTML-like tags). Must be Capitalized
function Greeting({ name }: { name: string }) {
  return (
    <View>
      <Text>Hello {name}</Text>
    </View>
  );
}
example PROPS: component parameters: 
interface CardProps {
  title: string;
  onPress: () => void;          // a function prop: no arguments, returns nothing
  onPick: (e: Energy) => void;  // a function prop that receives an Energy
}
function Card({ title, onPress }: CardProps) { ... }

// using it:
<Card title="Today" onPress={() => console.log('hi')} />

STRINGS GO IN QUOTES, ALL ELSE IN {}

State: data that, when it changes, redraws the COMPONENT
const [count, setCount] = useState<number>(0);   // [current value, function to change it]
setCount(count + 1);                              // triggers a redraw with the new value
const [logs, setLogs] = useState<Logs>({});       // type needed when the start value is empty
setLogs(patchEntry(logs, key, { status: 'full' }));   // never edit logs in place

EFFECTS: code that runs after screen is drawn. 
useEffect(() => {
  async function init() {
    const saved = await fakeLoad();
    setLogs(saved);
  }
  init();
}, []);        // [] means "run once, on the first draw"
*/ 
