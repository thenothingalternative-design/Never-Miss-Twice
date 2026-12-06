import { useEffect } from 'react'; 
import { View, Text } from 'react-native';
import { useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native'; 
import { TextInput, ScrollView } from 'react-native';
import { Pressable, StyleSheet } from 'react-native';

const colors = {
    bg: '#fafafa', text: '#1b1b1b', muted: '#6b6b6b',
    primary: '#2e7d32', gray: '#e0e0e0', card: '#ffffff', danger: '#c62828',
};

Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldShowBanner: true, 
        shouldShowList: true, 
        shouldPlaySound: false, 
        shouldSetBadge: false,
    }),
});

type Status = 'full' | 'tiny' | 'micro' | 'miss' | 'pause' ; 
type Energy = 0 | 1 | 2; 
interface Entry { status?: Status; energy?: Energy; reason?: string} 
type Logs = Record <string, Entry>; 
type Screen = 'today' | 'progress';

interface Config { 
    name: string; time: string; start: string, rest: number[], full: string, tiny: string, micro: string, level: 'tiny' | 'micro'
}
interface Result {
    done: number; expected: number; score: number 
}
interface Data { cfg: Config | null; logs: Logs}

async function scheduleReminder(time: string, name: string): Promise<void> {
    const [hour, minute] = time.split(':').map(Number);
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('default', {
            name: 'default', 
            importance: Notifications.AndroidImportance.DEFAULT,
        });
    }
    const { status } = await Notifications.requestPermissionsAsync();
    if (status !== 'granted') return;

    await Notifications.scheduleNotificationAsync({
    content: { title: name, body: 'Two minutes is enough'},
    trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: hour,
        minute: minute,
        },
    })
}

function baseWeight(status: Status): number { 
    switch(status){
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

function toKey(d: Date): string {
    let year = d.getFullYear(); 
    let month = d.getMonth() + 1; 
    let date = d.getDate(); 
    //let day = d.getDay(); 

    const mm = String(month).padStart(2, '0'); 
    const dd = String(date).padStart(2, '0'); 

    const paddedD = `${year}-${mm}-${dd}`; 
    return paddedD; 
}

function fromKey(key: string): Date { 
    const [y, m, day] = key.split('-').map(Number); 
    const d1 = new Date(y, m - 1, day); 
    return d1;  
}

function addDays(key: string, n: number): string { 
    const unkeyed = fromKey(key); 
    const next = new Date(unkeyed); 
    next.setDate(next.getDate() + n); 
    const rekeyed = toKey(next); 
    return rekeyed; 
}

const daysBetween= (a: string, b: string): number => {
    const ms = fromKey(b).getTime() - fromKey(a).getTime();
    const days = Math.round(ms / 86400000);   
    return days; 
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

function isRestDay(key: string, rest: number[]): boolean { 
    const givenDay = fromKey(key); 
    const givenWeekday = givenDay.getDay(); 
    return rest.includes(givenWeekday); 
}

function lastDays(endKey: string, count: number): string[] {
    const out: string[] = []; 
    for (let i=0; i< count; i++) {
        out.push(addDays(endKey, i -(count-1) ))
    }
    return out; 
}

function describe({ status, energy}: Entry): string {
    return `${status ?? 'none'} energy ${energy ?? 'none'}`
}

function patchEntry(logs: Logs, key: string, patch: Entry): Logs { 
    const logs1: Logs = { 
        ...logs, [key]: { ... logs[key], ...patch}
    }
    return logs1; 
}

function compute(logs: Logs, cfg: Config, endKey: string, days: number): Result {
    const out: string[] = lastDays(endKey, days)
    let expected: number = 0;
    let prevMissed= false; 
    let tinyRun = 0; 
    let done: number = 0;
    for (let i = 0; i < days; i++){
        const date = out[i];
        const status = logs[date]?.status;
        const restUnlogged = isRestDay(date, cfg.rest) && (status === undefined || status === 'miss');
        if (
            (date < cfg.start && status === undefined) ||
            restUnlogged ||
            (date === endKey && status === undefined) ||
            status === 'pause'
        ) {
            continue;
        } else {
            expected += 1; 
            const missed = status === undefined || status === 'miss'; 
            if (missed) {
                tinyRun = 0; 
                if (prevMissed === false) {
                    prevMissed = true; 
                } else { 
                    expected += 0.5;    
                    prevMissed = true;                 
                }
            } else {
                let weight = baseWeight(status); 
                if (status === 'tiny'){
                    weight = Math.max(0.3, 0.6 - 0.05 * tinyRun)
                    } 
                if (prevMissed){
                        weight += 0.25; 
                    } 
                if (logs[date]?.energy === 0){
                        weight += 0.2
                } 
                done += weight; 
                prevMissed = false; 
                tinyRun = status === 'tiny' ? tinyRun + 1 : 0; 
            }
        }
    } 
    let score = 0; 
    if (expected === 0){
        score = 0; 
    } else {
        score = done / expected
    }
    return {done, expected, score}
}

function missStreak(logs: Logs, cfg: Config, today: string): number {
    let date = today;
    let missedStreak = 0;
    while (true) {
        date = addDays(date, -1); 
        if (date < cfg.start) break; 
        if (logs[date]?.status === 'pause' || isRestDay(date, cfg.rest)) {
            continue; 
        } else if (logs[date]?.status === undefined || logs[date]?.status === 'miss') {
            missedStreak += 1; 
        } else {
            break;
        }
    }
    return missedStreak; 
}

async function saveData(data: Data): Promise<void> {
    await AsyncStorage.setItem('data', JSON.stringify(data)); 
}

async function loadData(): Promise<Data> {
    const storedData = await AsyncStorage.getItem('data'); 
    if (storedData === null) return { cfg: null, logs: {}}; 
    try{
        return JSON.parse(storedData)
    } catch {
        return { cfg: null, logs: {}}; }
}

interface EnergyPickerProps {
    value?: Energy 
    onPick: (energy: Energy) => void; 
}

function EnergyPicker({value, onPick}: EnergyPickerProps) {
    const levels: Energy[] = [0, 1, 2]; 
    return (
        <View style= {styles.row}>
            {levels.map(level => (
                <Btn key={level} title={`Level ${level}`} onPress={() => (
                    onPick(level))} />
                ))}
            <Text style={styles.body}>Energy: {value ?? 'none'}</Text>
        </View>
    ); 
}

const demoCfg: Config = {
    name: 'Demo', time: '08:00', start: '2026-11-01', rest: [],
    full: '', tiny: '', micro: '', level: 'tiny',
};
    
function demoLogs(missed: boolean): Logs { 
    if (missed) {
        return {
            ['2026-11-01']: {status: 'full'}, 
            ['2026-11-02']: {status: 'full'}, 
            ['2026-11-03']: {status: 'miss'}, 
            ['2026-11-04']: {status: 'tiny'},
            ['2026-11-05']: {status: 'full'}
        }
    } 
    return {
        ['2026-11-01']: {status: 'full'}, 
        ['2026-11-02']: {status: 'full' }, 
        ['2026-11-03']: {status: 'full'}, 
        ['2026-11-04']: {status: 'full'},
        ['2026-11-05']: {status: 'full'}
    }
}

interface OnboardingProps { onDone: (cfg: Config) => void }

function Onboarding({ onDone }: OnboardingProps) {
    const [step, setStep]   = useState<'contract' | 'demo' | 'setup'>('contract');
    const [name, setName]   = useState('');
    const [full, setFull]   = useState('');
    const [tiny, setTiny]   = useState('');
    const [micro, setMicro] = useState('');
    const [time, setTime]   = useState('');
    const [rest, setRest]   = useState<number[]>([]);
    const [error, setError] = useState('');
    const [missed, setMissed] = useState(false); 
    if (step === 'contract') {
        return ( 
        <View style={styles.screen}>
            <Text style={styles.title}> Missing once is normal. The only rule I've got for you is to Never Miss Twice.</Text>
            <Btn title="Aight I won't" onPress={() => setStep('setup')}/>
        </View> );
    }
    const save = () => {
        if (name.trim() === '') { setError('Name is required'); return; }
        if (!/^\d{2}:\d{2}$/.test(time)) {
            { setError('Invalid Time'); return; }
        } 
        const [hour, minute] = time.split(':').map(Number)
        if (hour > 23 || hour < 0 || minute > 59 || minute < 0) {
            { setError('Invalid Time'); return; }
        }
        setStep('demo'); 
    };
    if (step === 'demo') {
        const {score, expected} = compute(demoLogs(missed), demoCfg, '2026-11-05', 5)
        return ( 
            <View style={styles.screen}> 
                <Text style={styles.title}> A streak app would reset to 0 here. This app doesn't.</Text> 
                <Text style={styles.title}> 5-day score: {expected === 0 ? '—' : `${Math.round(score * 100)}%`}</Text>
                <Btn title={missed ? 'Undo' : 'Simulate a Missed Day'} onPress={() => setMissed(!missed)}/>
                <Btn title="Start Tracking" onPress={() => onDone({ name, time, start: toKey(new Date()), rest, full, tiny, micro, level: 'tiny' })} />
                <View style={styles.grid}>
                    {lastDays('2026-11-05', 5).map(date => (
                        <View key={date} style={[styles.cell, { backgroundColor: colorFor(demoLogs(missed)[date]?.status) }]} />
                    ))}
                </View>
            </View>
            );
        }
    return ( 
        <ScrollView contentContainerStyle={styles.scroll}>
            <Text style={styles.label}> Habit Name:</Text>
            <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="Habit Name" />
            <Text style={styles.label}> Full Version:</Text>
            <TextInput style={styles.input} value={full} onChangeText={setFull} placeholder="Full Version" />
            <Text style={styles.label}> Tiny Version:</Text>
            <TextInput style={styles.input} value={tiny} onChangeText={setTiny} placeholder="Tiny Version" />
            <Text style={styles.label}> Micro Version:</Text>
            <TextInput style={styles.input} value={micro} onChangeText={setMicro} placeholder="Micro Version" />
            <Text style={styles.label}> Reminder Time:</Text>
            <TextInput style={styles.input} value={time} onChangeText={setTime} placeholder="08:00" />
            <Text style={styles.label}> Rest Days:</Text>
            {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((label, i)=> (
                <Btn light={!rest.includes(i)}
                    key={label}
                    title={rest.includes(i) ? `✓ ${label}` : label}
                    onPress={() => setRest(
                        rest.includes(i) ? rest.filter(x => x !== i) : [...rest, i]
                    )}
                />
            ))}
            {error !== '' && <Text style={styles.error}>{error}</Text>}
            <Btn title="Save" onPress={save} />
        </ScrollView>
     );
}

interface TodayScreenProps {
  cfg: Config;
  logs: Logs;
  today: string;
  onUpdate: (date: string, patch: Entry) => void;
}

function TodayScreen({ cfg, logs, today, onUpdate }: TodayScreenProps) {
    const yesterday = addDays(today, -1);
    const needsCheckin =
        yesterday >= cfg.start &&
        !isRestDay(yesterday, cfg.rest) &&
        logs[yesterday]?.status === undefined;

    const downscaled = missStreak(logs, cfg, today) >= 2;
    const { score, expected } = compute(logs, cfg, today, 30);
    return (
        <ScrollView>
            {needsCheckin && (
                <View style={styles.card}>
                    <Text style={styles.title}>How did yesterday go?</Text>
                    <Btn title={cfg.full} onPress={() => onUpdate(yesterday, { status: 'full' })} />
                    <Btn title={cfg.tiny} onPress={() => onUpdate(yesterday, { status: 'tiny' })} />
                    <Btn title={cfg.micro} onPress={() => onUpdate(yesterday, { status: 'micro' })} />
                    <Btn title="Missed" onPress={() => onUpdate(yesterday, { status: 'miss' })} />
                    <Btn title="Pause" onPress={() => onUpdate(yesterday, { status: 'pause' })} />
                </View>
            )}

            <EnergyPicker value={logs[today]?.energy} onPick={n => onUpdate(today, { energy: n })} />

            {downscaled ? (
                <View>
                    <Text>Two misses in a row. Let's make today tiny.</Text>
                    <Btn title={cfg.micro} onPress={() => onUpdate(today, { status: 'micro' })} />
                </View>
            ) : (
                <View>
                    <Btn title={cfg.full} onPress={() => onUpdate(today, { status: 'full' })} />
                    <Btn title={cfg.tiny} onPress={() => onUpdate(today, { status: 'tiny' })} />
                </View>
            )}

            <Text>{describe(logs[today] ?? {})}</Text>
            <Text>30-day score: {expected === 0 ? '—' : `${Math.round(score * 100)}%`}</Text>
        </ScrollView>
    );
}

interface ProgressScreenProps {
  cfg: Config; logs: Logs; today: string;
  onUpdate: (date: string, patch: Entry) => void;
}

function colorFor(status?: Status): string {
    if (status === 'full') return '#2e7d32';                      
    if (status === 'tiny' || status === 'micro') return '#a5d6a7'; 
    return '#e0e0e0';                                             
}

function ProgressScreen({ cfg, logs, today, onUpdate }: ProgressScreenProps) {
    const [picked, setPicked] = useState<string | null>(null);
    const recent = compute(logs, cfg, today, 30);
    const firstKey = Object.keys(logs).reduce(
        (earliest, key) => (key < earliest ? key : earliest),
        cfg.start
    );    
    const allTime = compute(logs, cfg, today, daysBetween(firstKey, today) + 1);    
    const dates = lastDays(today, 30);

    const percentage = (result: Result): string =>
        result.expected === 0 ? '—' : `${Math.round(result.score * 100)}%`;

    const countOf = (status: Status): number =>
        dates.filter(date => logs[date]?.status === status).length;

    const isMissed = (date: string): boolean => {
        const status = logs[date]?.status;
        if (status === 'miss') return true;
        return status === undefined && date < today && date >= cfg.start && !isRestDay(date, cfg.rest);
    };
    const missedCount = dates.filter(isMissed).length;

    const choose = (status: Status) => {
        if (picked === null) return;
        onUpdate(picked, { status });
        setPicked(null);
    };

    return (
        <ScrollView>
            <View style={styles.card}>
                <Text style={styles.label}>Last 30 days</Text>
                <Text style={styles.title}>{percentage(recent)}</Text>
                <Text style={styles.label}>All time</Text>
                <Text style={styles.title}>{percentage(allTime)}</Text>
            </View>

            <View style={styles.card}>
                <Text style={styles.body}>Full: {countOf('full')}</Text>
                <Text style={styles.body}>Tiny: {countOf('tiny')}</Text>
                <Text style={styles.body}>Micro: {countOf('micro')}</Text>
                <Text style={styles.body}>Missed: {missedCount}</Text>
            </View>

            <View style={styles.card}>
                <Text style={styles.label}>Last 30 days (tap a day to change it)</Text>
                <View style={styles.grid}>
                    {dates.map(date => (
                        <Pressable
                            key={date}
                            onPress={() => setPicked(date)}
                            style={[styles.cell, { backgroundColor: colorFor(logs[date]?.status) }]}
                        />
                    ))}
                </View>
            </View>

            {picked !== null && (
                <View style={styles.card}>
                    <Text style={styles.body}>{picked}</Text>
                    <Btn title={cfg.full} onPress={() => choose('full')} />
                    <Btn title={cfg.tiny} onPress={() => choose('tiny')} />
                    <Btn title={cfg.micro} onPress={() => choose('micro')} />
                    <Btn title="Missed" onPress={() => choose('miss')} light />
                    <Btn title="Pause" onPress={() => choose('pause')} light />
                    <Btn title="Cancel" onPress={() => setPicked(null)} light />
                </View>
            )}
        </ScrollView>
    );
}

interface BtnProps { title: string; onPress: () => void; light?: boolean }
function Btn({ title, onPress, light }: BtnProps) {
    return (
        <Pressable onPress={onPress} style={[styles.btn, light && styles.btnLight]}>
            <Text style={[styles.btnText, light && styles.btnTextDark]}>{title}</Text>
        </Pressable>
    );
}

export default function App() { 
    const [data, setData] = useState<Data | null>(null); 
    const today = toKey(new Date()); 
    const [screen, setScreen] = useState<Screen>('today');

    useEffect(() => {
        async function init() {
            const saved = await loadData();
            setData(saved);
        }
        init();
    }, []);
    useEffect(() => {
        if (data?.cfg)
            scheduleReminder(data.cfg.time, data.cfg.name)
    }, [data?.cfg]); 

    if (data === null){
        return(
        <View style={styles.screen}>
            <Text> Loading...</Text>
        </View>);
    }
    if (data.cfg === null){
        return(
            <Onboarding onDone={cfg => { 
                const next = {...data, cfg: cfg};
                setData(next); 
                saveData(next);
            }} />
        )
    }
    const update = (date: string, patch: Entry) => {
        const next = patchEntry(data.logs, date, patch); 
        setData({...data, logs:next}); 
        saveData({...data, logs:next}); 
    }   
    
    return (
        <View style={styles.screen}>
            <View style={styles.row}>
                <Btn title="Today" onPress={() => setScreen('today')} light={screen !== 'today'} />
                <Btn title="Progress" onPress={() => setScreen('progress')} light={screen !== 'progress'} />
            </View>
            {screen === 'today' && (
                <TodayScreen cfg={data.cfg} logs={data.logs} today={today} onUpdate={update} />
            )}
            {screen === 'progress' && (
                <ProgressScreen cfg={data.cfg} logs={data.logs} today={today} onUpdate={update} />
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg, paddingTop: 60, paddingHorizontal: 16 },
    scroll: { paddingTop: 60, paddingHorizontal: 16, paddingBottom: 40 },
    title: { fontSize: 24, fontWeight: 'bold', color: colors.text, marginBottom: 8 },
    label: { fontSize: 14, color: colors.muted, marginTop: 12, marginBottom: 4 },
    body: { fontSize: 16, color: colors.text, marginVertical: 4 },
    card: { backgroundColor: colors.card, borderRadius: 12, padding: 16, marginVertical: 8 },
    input: { borderWidth: 1, borderColor: colors.gray, borderRadius: 8, padding: 10, backgroundColor: '#fff' },
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    btn: { backgroundColor: colors.primary, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 10, marginVertical: 4 },
    btnLight: { backgroundColor: colors.gray },
    btnText: { color: '#fff', fontSize: 16, fontWeight: '600', textAlign: 'center' },
    btnTextDark: { color: colors.text },
    error: { color: colors.danger, marginVertical: 4 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 8 },
    cell: { width: 24, height: 24, margin: 2, borderRadius: 4 },
});
