import { useEffect } from 'react';
import { View, Text, Button } from 'react-native';
import { useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: false,
        shouldSetBadge: false,
    }),
});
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
async function scheduleReminder(time, name) {
    const [hour, minute] = time.split(':').map(Number);
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('default', {
            name: 'default',
            importance: Notifications.AndroidImportance.DEFAULT,
        });
    }
    const { status } = await Notifications.requestPermissionsAsync();
    if (status !== 'granted')
        return;
    await Notifications.scheduleNotificationAsync({
        content: { title: name, body: 'Two minutes is enough' },
        trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DAILY,
            hour: hour,
            minute: minute,
        },
    });
}
function baseWeight(status) {
    switch (status) {
        case 'full':
            return 1;
        case 'tiny':
            return 0.6;
        case 'micro':
            return 0.4;
        case 'miss':
            return 0;
        case 'pause':
            return 0;
    }
}
/*
console.log(logs['2026-11-01']?.status);
console.log(logs['2026-11-01']?.status === 'full');
console.log(logs['2026-11-02']?.status === 'full');
*/
const simpleScore = (logs) => {
    const dates = Object.keys(logs);
    const totalScore = dates.reduce((sum, date) => {
        const status = logs[date]?.status;
        if (status === undefined)
            return sum;
        else
            return sum + baseWeight(status);
    }, 0);
    const totalDays = (dates.filter(date => logs[date]?.status !== 'pause')).length;
    if (totalDays === 0) {
        return 0;
    }
    else {
        const score = totalScore / totalDays;
        return score;
    }
};
//console.log(simpleScore(logs));
function toKey(d) {
    let year = d.getFullYear();
    let month = d.getMonth() + 1;
    let date = d.getDate();
    //let day = d.getDay(); 
    const mm = String(month).padStart(2, '0');
    const dd = String(date).padStart(2, '0');
    const paddedD = `${year}-${mm}-${dd}`;
    return paddedD;
}
function fromKey(key) {
    const [y, m, day] = key.split('-').map(Number);
    const d1 = new Date(y, m - 1, day);
    return d1;
}
function addDays(key, n) {
    const unkeyed = fromKey(key);
    const next = new Date(unkeyed);
    next.setDate(next.getDate() + n);
    const rekeyed = toKey(next);
    return rekeyed;
}
/*
console.log(toKey(new Date(2026, 10, 4)));
console.log(toKey(new Date(2026, 2, 5)));
console.log(fromKey('2026-11-4'));
console.log(fromKey('2026-02-05'));
console.log(addDays('2026-11-30', 1));
console.log(addDays('2026-11-30', -1));
console.log(addDays('2026-11-30', 0));
*/
//check is day of the week a rest day
function isRestDay(key, rest) {
    const givenDay = fromKey(key);
    const givenWeekday = givenDay.getDay();
    return rest.includes(givenWeekday);
}
function lastDays(endKey, count) {
    const out = [];
    for (let i = 0; i < count; i++) {
        out.push(addDays(endKey, i - (count - 1)));
    }
    return out;
}
function describe({ status, energy }) {
    return `${status ?? 'none'} energy ${energy ?? 'none'}`;
}
function setEntry(logs, key, entry) {
    const logs1 = {
        ...logs, [key]: entry
    };
    return logs1;
}
/*
const updated = setEntry(logs, '2026-11-05', { status: 'full' });
console.log(Object.keys(logs).length);      // 4
console.log(Object.keys(updated).length);   // 5
*/
function patchEntry(logs, key, patch) {
    const logs1 = {
        ...logs, [key]: { ...logs[key], ...patch }
    };
    return logs1;
}
function compute(logs, cfg, endKey, days) {
    const out = lastDays(endKey, days);
    let expected = 0;
    let prevMissed = false;
    let tinyRun = 0;
    let done = 0;
    for (let i = 0; i < days; i++) {
        const date = out[i];
        const status = logs[date]?.status;
        if (out[i] < cfg.start || isRestDay(out[i], cfg.rest) || out[i] === endKey && status === undefined || status === 'pause') {
            continue;
        }
        else {
            expected += 1;
            const missed = status === undefined || status === 'miss';
            if (missed) {
                tinyRun = 0;
                if (prevMissed === false) {
                    prevMissed = true;
                }
                else {
                    expected += 0.5;
                    prevMissed = true;
                }
            }
            else {
                let weight = baseWeight(status);
                if (status === 'tiny') {
                    weight = Math.max(0.3, 0.6 - 0.05 * tinyRun);
                }
                if (prevMissed) {
                    weight += 0.25;
                }
                if (logs[date]?.energy === 0) {
                    weight += 0.2;
                }
                done += weight;
                prevMissed = false;
                tinyRun = status === 'tiny' ? tinyRun + 1 : 0;
            }
        }
    }
    let score = 0;
    if (expected === 0) {
        score = 0;
    }
    else {
        score = done / expected;
    }
    return { done, expected, score };
}
const cfg = {
    name: 'Read', time: '08:00', start: '2026-11-01', rest: [],
    full: '10 pages', tiny: '1 page', micro: '1 sentence', level: 'tiny',
};
const end = '2026-11-03';
// 1. expect done 1.85, expected 3
console.log(compute({
    '2026-11-01': { status: 'full' },
    '2026-11-02': { status: 'miss' },
    '2026-11-03': { status: 'tiny' },
}, cfg, end, 3));
// 2. expect done 1.25, expected 3.5
console.log(compute({
    '2026-11-01': { status: 'miss' },
    '2026-11-02': { status: 'miss' },
    '2026-11-03': { status: 'full' },
}, cfg, end, 3));
// 3. expect done 1.65, expected 3
console.log(compute({
    '2026-11-01': { status: 'tiny' },
    '2026-11-02': { status: 'tiny' },
    '2026-11-03': { status: 'tiny' },
}, cfg, end, 3));
// 4. expect done 1.2, expected 1
console.log(compute({
    '2026-11-03': { status: 'full', energy: 0 },
}, cfg, end, 1));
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
async function saveLogs(logs) {
    await AsyncStorage.setItem('logs', JSON.stringify(logs));
}
async function loadLogs() {
    const storedLogs = await AsyncStorage.getItem('logs');
    if (storedLogs === null)
        return {};
    try {
        return JSON.parse(storedLogs);
    }
    catch {
        return {};
    }
}
/*
function EnergyPicker({value, onPick}: EnergyPickerProps) {
    <View>
        <Button title="Level 0" onPress={() => onPick(0)} />
        <Button title="Level 1" onPress={() => onPick(1)} />
        <Button title="Level 2" onPress={() => onPick(2)} />
    </View>
}
*/
function EnergyPicker({ value, onPick }) {
    const levels = [0, 1, 2];
    return (<View>
            {levels.map(level => (<Button key={level} title={`Level ${level}`} onPress={() => (onPick(level))}/>))}
            <Text>Energy: {value ?? 'none'}</Text>
        </View>);
}
export default function App() {
    const [logs, setLogs] = useState({});
    const today = toKey(new Date());
    useEffect(() => {
        async function init() {
            const saved = await loadLogs();
            setLogs(saved);
            scheduleReminder('08:00', 'Read');
        }
        init();
    }, []);
    function update(patch) {
        const next = patchEntry(logs, today, patch);
        setLogs(next);
        saveLogs(next);
    }
    return (<View>
            <EnergyPicker value={logs[today]?.energy} onPick={n => update({ energy: n })}/>
            <Button title="Full" onPress={() => update({ status: 'full' })}/> 
            <Button title="Tiny" onPress={() => update({ status: 'tiny' })}/> 
            <Text> {describe(logs[today] ?? {})} </Text>
            <Text> {simpleScore(logs)}</Text>
        </View>);
}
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
