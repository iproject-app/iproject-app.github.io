import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon, Part, Sub } from './bits';
import { font, looks, SIDE, useLook, type LookName } from './look';
import { SIGNS_IN } from './server';
import { Card } from './Sheet';
import { who, type Who } from './signin';

/** AP for Ana Prado, A for ana@example.com. */
export function initials({ name, email }: Who): string {
  const words = (name || email).trim().split(/\s+/).filter(Boolean);
  const letters = [words[0], ...(words.length > 1 ? [words[words.length - 1]] : [])].map((word) => [...(word ?? '')][0] ?? '');
  return letters.join('').toUpperCase();
}

export function useWho(): Who | null {
  const [found, setFound] = useState<Who | null>(null);
  useEffect(() => {
    if (!SIGNS_IN) return;
    let gone = false;
    void who().then((one) => { if (!gone) setFound(one); }, () => undefined);
    return () => {
      gone = true;
    };
  }, []);
  return found;
}

function Mark({ of, size }: { of: Who | null; size: number }) {
  const look = useLook();
  const blue = looks.blue.back;
  const [back, front] = look === looks.blue ? ['#ffffff', blue] : [blue, '#ffffff'];
  const letters = of ? initials(of) : '';
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: back, alignItems: 'center', justifyContent: 'center' }}>
      {letters ? <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: font.bold, fontSize: size * 0.36, color: front }}>{letters}</Text> : <Icon name="person" color={front} size={size * 0.52} />}
    </View>
  );
}

export function You({ of, onPress }: { of: Who | null; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="You, people, color and sign out" hitSlop={6} onPress={onPress} style={({ pressed }) => pressed && s.pressed}>
      <Mark of={of} size={48} />
    </Pressable>
  );
}

const COLORS: { id: LookName; label: string }[] = [
  { id: 'white', label: 'White' },
  { id: 'black', label: 'Black' },
  { id: 'blue', label: 'Blue' },
];

export function YouCard({ of, now, onLook, onPeople, onSignOut, onClose }: { of: Who | null; now: LookName; /** Without it, the person owns no project to share. */ onPeople?: () => void; onLook: (next: LookName) => void; onSignOut: () => void; onClose: () => void }) {
  const look = useLook();
  return (
    <Card title="You" onClose={onClose}>
      {() => (
        <View>
          {of ? (
            <View accessible style={s.who}>
              <Mark of={of} size={56} />
              <View style={s.grow}>
                {of.name ? <Text style={[s.name, { color: look.text }]}>{of.name}</Text> : null}
                <Text style={[s.email, { color: look.soft }]}>{of.email}</Text>
              </View>
            </View>
          ) : null}
          {onPeople ? <View style={s.people}><Sub title="People" note="Who can open your projects" onPress={onPeople} /></View> : null}
          <Part title="Color" />
          <View style={s.colors}>
            {COLORS.map(({ id, label }) => (
              <Pressable key={id} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: id === now }} onPress={() => onLook(id)} style={s.color}>
                <View style={[s.ring, { borderColor: id === now ? look.text : 'transparent' }]}>
                  <View style={[s.swatch, { backgroundColor: looks[id].back, borderColor: look.soft }]} />
                </View>
                <Text style={[s.label, { color: look.text }]}>{label}</Text>
              </Pressable>
            ))}
          </View>
          {SIGNS_IN ? <View style={[s.out, { borderTopColor: look.rule }]}><Sub title="Sign out" onPress={onSignOut} /></View> : null}
        </View>
      )}
    </Card>
  );
}

const s = StyleSheet.create({
  grow: { flex: 1 },
  pressed: { opacity: 0.55 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: SIDE, paddingTop: 12 },
  name: { fontFamily: font.bold, fontSize: 19, lineHeight: 25 },
  email: { fontFamily: font.text, fontSize: 15, lineHeight: 20 },
  colors: { flexDirection: 'row', gap: 6, paddingHorizontal: SIDE - 5, paddingTop: 4, paddingBottom: 16 },
  color: { flex: 1, alignItems: 'center' },
  ring: { alignSelf: 'stretch', padding: 3, borderWidth: 3, borderRadius: 22 },
  swatch: { height: 78, borderRadius: 15, borderWidth: 1.5 },
  label: { fontFamily: font.bold, fontSize: 16, marginTop: 4 },
  people: { paddingTop: 8 },
  out: { borderTopWidth: 1 },
});
