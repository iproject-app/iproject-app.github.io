import { useEffect, useState } from 'react';
import { Image, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { Say } from './bits';
import { useHome } from './home';
import { useLook } from './look';
import { headers, SERVER } from './server';

interface What {
  path: string;
  isPdf: boolean;
}

/** The server gives a receipt only to somebody who is signed in. */
function useSource(path: string) {
  const { token } = useHome();
  const [source, setSource] = useState<{ uri: string; headers: Record<string, string> } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let gone = false;
    setSource(null);
    setFailed(false);
    headers(token).then(
      (known) => !gone && setSource({ uri: `${SERVER}${path}`, headers: known }),
      () => !gone && setFailed(true),
    );
    return () => {
      gone = true;
    };
  }, [path, token]);
  return { source, failed, fail: () => setFailed(true) };
}

const FAILED = 'The receipt did not load. Check your connection.';

/** The top of a receipt, inside a sheet. */
export function Peek({ path, isPdf }: What) {
  const look = useLook();
  const { source, failed, fail } = useSource(path);
  if (failed) return <Say ask>{FAILED}</Say>;
  return (
    <View accessible accessibilityLabel="The receipt" pointerEvents="none" style={[s.peek, { backgroundColor: look.quiet }]}>
      {source ? (
        isPdf ? <WebView source={source} style={s.fill} scrollEnabled={false} onError={fail} onHttpError={fail} /> : <TopOfPicture source={source} onFail={fail} />
      ) : null}
    </View>
  );
}

function TopOfPicture({ source, onFail }: { source: { uri: string; headers: Record<string, string> }; onFail: () => void }) {
  const [shape, setShape] = useState(0.7);
  return (
    <Image
      source={source}
      onError={onFail}
      onLoad={({ nativeEvent: { source: size } }) => size.height > 0 && setShape(size.width / size.height)}
      style={{ width: '100%', aspectRatio: shape }}
      resizeMode="cover"
    />
  );
}

/** The whole of it, and two fingers make it larger. */
export function Whole({ path, isPdf }: What) {
  const { width } = useWindowDimensions();
  const { source, failed, fail } = useSource(path);
  const [shape, setShape] = useState(0.7);
  if (failed) return <View style={s.pad}><Say ask>{FAILED}</Say></View>;
  if (!source) return null;
  if (isPdf) return <WebView source={source} style={s.fill} onError={fail} onHttpError={fail} />;
  return (
    <ScrollView style={s.fill} maximumZoomScale={5} minimumZoomScale={1} contentContainerStyle={s.pad}>
      <Image
        accessibilityLabel="The receipt"
        source={source}
        onError={fail}
        onLoad={({ nativeEvent: { source: size } }) => size.height > 0 && setShape(size.width / size.height)}
        style={{ width: width - 44, height: (width - 44) / shape }}
        resizeMode="contain"
      />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  fill: { flex: 1 },
  pad: { paddingHorizontal: 22, paddingBottom: 40 },
  peek: { height: 196, marginTop: 8, borderRadius: 10, overflow: 'hidden' },
});
