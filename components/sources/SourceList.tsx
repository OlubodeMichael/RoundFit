import Ionicons from '@expo/vector-icons/Ionicons';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import {
  LayoutAnimation,
  Linking,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  UIManager,
  View,
} from 'react-native';

import { SOURCE_GROUPS, SOURCES, type SourceGroupId, type SourceId } from '@/constants/sources';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

export interface SourceListPalette {
  card: string;
  edge: string;
  sunken: string;
  hi: string;
  mid: string;
  accent: string;
}

interface Props {
  groupIds: SourceGroupId[];
  P: SourceListPalette;
  /** Groups expanded on first render. All start collapsed by default. */
  initiallyOpen?: SourceGroupId[];
}

async function openSource(url: string) {
  try {
    await WebBrowser.openBrowserAsync(url);
  } catch {
    Linking.openURL(url).catch(() => {});
  }
}

/** Accordion of citation cards: what RoundFit calculates, then the sources it is based on. */
export function SourceList({ groupIds, P, initiallyOpen = [] }: Props) {
  const [open, setOpen] = useState<Set<SourceGroupId>>(() => new Set(initiallyOpen));

  const toggle = (id: SourceGroupId) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <View style={s.list}>
      {groupIds.map((id) => {
        const group = SOURCE_GROUPS[id];
        const isOpen = open.has(id);
        return (
          <View key={id} style={[s.group, { backgroundColor: P.card, borderColor: P.edge }]}>
            <TouchableOpacity
              style={s.groupHeader}
              activeOpacity={0.7}
              onPress={() => toggle(id)}
              accessibilityRole="button"
              accessibilityState={{ expanded: isOpen }}
              accessibilityLabel={`${group.title}. ${group.sources.length} sources.`}
              accessibilityHint={isOpen ? 'Collapses this section' : 'Shows how this is calculated and its sources'}
            >
              <View style={s.groupHeaderCopy}>
                <Text style={[s.groupTitle, { color: P.hi }]}>{group.title}</Text>
                <Text style={[s.groupCount, { color: P.mid }]}>
                  {group.sources.length} {group.sources.length === 1 ? 'source' : 'sources'}
                </Text>
              </View>
              <Ionicons name={isOpen ? 'chevron-up' : 'chevron-down'} size={18} color={P.mid} />
            </TouchableOpacity>

            {isOpen && (
              <View style={s.groupBody}>
                <Text style={[s.howWeUseIt, { color: P.mid }]}>{group.howWeUseIt}</Text>
                <Text style={[s.basedOn, { color: P.accent }]}>BASED ON</Text>
                <View style={s.sources}>
                  {group.sources.map((sourceId) => (
                    <SourceRow key={sourceId} id={sourceId} P={P} />
                  ))}
                </View>
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

function SourceRow({ id, P }: { id: SourceId; P: SourceListPalette }) {
  const src = SOURCES[id];
  return (
    <TouchableOpacity
      style={[s.row, { backgroundColor: P.sunken }]}
      activeOpacity={0.7}
      onPress={() => openSource(src.url)}
      accessibilityRole="link"
      accessibilityLabel={`${src.title}. ${src.authors}, ${src.year}. Opens the source.`}
    >
      <View style={s.rowCopy}>
        <Text style={[s.rowTitle, { color: P.hi }]}>{src.title}</Text>
        <Text style={[s.rowMeta, { color: P.mid }]}>
          {src.authors} ({src.year}). {src.publisher}
        </Text>
        <Text style={[s.rowSupports, { color: P.mid }]}>{src.supports}</Text>
      </View>
      <Ionicons name="open-outline" size={16} color={P.accent} style={s.rowIcon} />
    </TouchableOpacity>
  );
}

const s = StyleSheet.create({
  list: { gap: 12 },
  group: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 15,
    gap: 12,
  },
  groupHeaderCopy: { flex: 1, gap: 2 },
  groupTitle: { fontSize: 16, fontWeight: '700', letterSpacing: -0.3 },
  groupCount: { fontSize: 12.5 },
  groupBody: { paddingHorizontal: 16, paddingBottom: 16 },
  howWeUseIt: { fontSize: 14, lineHeight: 20 },
  basedOn: { fontSize: 11, fontWeight: '700', letterSpacing: 0.8, marginTop: 14, marginBottom: 8 },
  sources: { gap: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
  },
  rowCopy: { flex: 1, gap: 3, paddingRight: 10 },
  rowTitle: { fontSize: 13.5, fontWeight: '600', lineHeight: 18 },
  rowMeta: { fontSize: 12, lineHeight: 16 },
  rowSupports: { fontSize: 12, lineHeight: 16, fontStyle: 'italic' },
  rowIcon: { marginTop: 2 },
});
