import { useRef, useState } from 'react';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Act, Icon, Say } from './bits';
import { isPdf, type Picked } from './files';
import { font, SIDE, useLook } from './look';
import { NewName, ProjectChips, useNewProject } from './projects';
import { Card } from './Sheet';
import { count } from './words';

export async function pickPhotos(): Promise<Picked[]> {
  const answer = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 0, orderedSelection: true, quality: 1 });
  return (answer.assets ?? []).map(({ uri, fileName }, i) => ({ uri, name: fileName ?? `Photo ${i + 1}.jpg`, isPdf: false }));
}

export async function pickFiles(): Promise<Picked[]> {
  const answer = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], multiple: true, copyToCacheDirectory: true });
  return (answer.assets ?? []).map(({ uri, name, mimeType }) => ({ uri, name, isPdf: isPdf(name, mimeType) }));
}

export type Way = 'camera' | 'photos' | 'files' | 'type';

const WAYS: { id: Way; icon: 'camera' | 'photo' | 'file' | 'pen'; title: string; note: string }[] = [
  { id: 'camera', icon: 'camera', title: 'Take photos', note: 'One after another' },
  { id: 'photos', icon: 'photo', title: 'Choose photos', note: 'As many as you like' },
  { id: 'files', icon: 'file', title: 'Choose files', note: 'PDF or picture' },
  { id: 'type', icon: 'pen', title: 'Type it in', note: 'When there is no receipt' },
];

export function AddCard({ onPick, onClose }: { onPick: (way: Way) => void; onClose: () => void }) {
  const look = useLook();
  return (
    <Card title="Add receipts" onClose={onClose}>
      {() => (
        <View style={s.ways}>
          {WAYS.map(({ id, icon, title, note }) => (
            <Pressable key={id} accessibilityRole="button" accessibilityLabel={`${title}. ${note}`} onPress={() => onPick(id)} style={({ pressed }) => [s.way, { borderBottomColor: look.rule }, pressed && { backgroundColor: look.quiet }]}>
              <Icon name={icon} size={28} />
              <View>
                <Text style={[s.wayTitle, { color: look.text }]}>{title}</Text>
                <Text style={[s.wayNote, { color: look.soft }]}>{note}</Text>
              </View>
            </Pressable>
          ))}
          <View style={s.way}>
            <Icon name="share" size={28} />
            <View style={s.grow}>
              <Text style={[s.wayTitle, { color: look.text }]}>From another app</Text>
              <Text style={[s.wayNote, { color: look.soft }]}>In WhatsApp, email or your bank, tap Share and pick iproject</Text>
            </View>
          </View>
        </View>
      )}
    </Card>
  );
}

/** Receipts that came from the Share button of another app. */
export function ShareCard({ files, onDone, onClose }: { files: Picked[]; onDone: (project?: string) => void; onClose: () => void }) {
  const fresh = useNewProject();
  const [to, setTo] = useState('');
  const naming = fresh.name !== null;
  const done = async () => {
    if (!naming) return onDone(to || undefined);
    const slug = await fresh.make();
    if (!slug) return;
    // When the files fail after this, the project is there and picked.
    setTo(slug);
    onDone(slug);
  };
  return (
    <Card title={`Add ${count(files.length, 'receipt')}`} onClose={onClose}>
      {() => (
        <View style={s.share}>
          <Say>{files.length === 1 ? 'Which project is it for?' : 'Which project are they for?'}</Say>
          <ScrollView style={s.shrink} keyboardShouldPersistTaps="handled">
            <ProjectChips now={to} first={{ id: '', label: 'Work it out' }} onPick={setTo} fresh={fresh} />
          </ScrollView>
          <NewName fresh={fresh} onDone={() => void done()} />
          <View style={s.line}><Act main busy={fresh.busy} off={naming && !fresh.name?.trim()} label={naming ? 'Create and add' : 'Add to inbox'} onPress={() => void done()} /></View>
        </View>
      )}
    </Card>
  );
}

/** Each photo is sent as it is taken, so closing the camera loses nothing. */
export function Camera({ onShot, onClose }: { onShot: (file: Picked) => void; onClose: () => void }) {
  const inset = useSafeAreaInsets();
  const [allowed, ask] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [shots, setShots] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(false);

  const shoot = async () => {
    if (busy) return;
    setBusy(true);
    setProblem(false);
    try {
      const photo = await camera.current?.takePictureAsync({ quality: 1 });
      if (!photo) throw new Error('No photo');
      onShot({ uri: photo.uri, name: `Photo ${shots + 1}.jpg`, isPdf: false });
      setShots(shots + 1);
    } catch {
      setProblem(true);
    } finally {
      setBusy(false);
    }
  };
  if (!allowed) return <View style={s.camera} />;
  return (
    <View style={s.camera} accessibilityViewIsModal>
      {allowed.granted ? <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" autofocus="on" /> : null}
      <Pressable accessibilityRole="button" accessibilityLabel="Close the camera" onPress={onClose} style={[s.shut, { top: inset.top + 4 }]}>
        <Icon name="close" color="#fff" />
      </Pressable>
      {allowed.granted ? (
        <View style={[s.under, { paddingBottom: inset.bottom + 16 }]}>
          <Text accessibilityLiveRegion="polite" style={s.say}>{problem ? 'That photo did not work. Take it again.' : shots ? `${shots} in the inbox. Next one, or Done.` : 'Photograph each receipt. They go to the inbox.'}</Text>
          <View style={s.controls}>
            <View style={s.side} />
            <Pressable accessibilityRole="button" accessibilityLabel="Take the photo" disabled={busy} onPress={() => void shoot()} style={[s.ring, busy && s.dim]}><View style={s.dot} /></Pressable>
            <View style={s.side}>
              {shots ? <Pressable accessibilityRole="button" onPress={onClose} style={s.done}><Text style={s.doneText}>Done</Text></Pressable> : null}
            </View>
          </View>
        </View>
      ) : (
        <View style={s.ask}>
          <Text style={s.say}>iproject needs the camera to photograph receipts.</Text>
          <Pressable accessibilityRole="button" onPress={() => void (allowed.canAskAgain ? ask() : Linking.openSettings())} style={s.done}>
            <Text style={s.doneText}>{allowed.canAskAgain ? 'Allow the camera' : 'Open Settings'}</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  grow: { flex: 1 },
  ways: { paddingTop: 6 },
  way: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 68, paddingVertical: 8, paddingHorizontal: SIDE, borderBottomWidth: 1, borderBottomColor: 'transparent' },
  wayTitle: { fontFamily: font.bold, fontSize: 19, lineHeight: 25 },
  wayNote: { fontFamily: font.text, fontSize: 15, lineHeight: 20 },
  share: { flexShrink: 1, paddingHorizontal: SIDE, paddingBottom: 6 },
  shrink: { flexGrow: 0, flexShrink: 1 },
  line: { flexDirection: 'row', marginTop: 20 },
  camera: { ...StyleSheet.absoluteFill, backgroundColor: '#000' },
  shut: { position: 'absolute', right: 14, width: 44, height: 44, borderRadius: 22, backgroundColor: '#0008', alignItems: 'center', justifyContent: 'center' },
  under: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 20, paddingHorizontal: 20, backgroundColor: '#0008' },
  say: { color: '#fff', textAlign: 'center', fontFamily: font.bold, fontSize: 17, marginBottom: 16 },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  side: { width: 90, alignItems: 'flex-end' },
  ring: { width: 82, height: 82, borderRadius: 41, borderWidth: 4, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  dim: { opacity: 0.4 },
  dot: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#fff' },
  done: { minHeight: 50, paddingHorizontal: 20, borderRadius: 25, backgroundColor: '#fff', justifyContent: 'center' },
  doneText: { color: '#000', fontFamily: font.bold, fontSize: 17 },
  ask: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40 },
});
