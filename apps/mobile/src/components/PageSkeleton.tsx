import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated } from 'react-native';
import { useTheme } from '../context/ThemeContext';

interface SkeletonProps {
  width?: number | string;
  height?: number;
  borderRadius?: number;
  style?: any;
}

export const Skeleton: React.FC<SkeletonProps> = ({
  width = '100%',
  height = 16,
  borderRadius = 8,
  style,
}) => {
  const { darkMode } = useTheme();
  const shimmerAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const shimmer = () => {
      Animated.sequence([
        Animated.timing(shimmerAnim, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(shimmerAnim, {
          toValue: 0,
          duration: 1000,
          useNativeDriver: true,
        }),
      ]).start(() => shimmer());
    };
    shimmer();
  }, [shimmerAnim]);

  const colors = {
    skeleton: darkMode ? '#1E293B' : '#F1F5F9',
    shimmer: darkMode ? '#334155' : '#E2E8F0',
  };

  return (
    <View style={[{ width, height, backgroundColor: colors.skeleton, borderRadius }, style]}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: colors.shimmer,
            borderRadius,
            opacity: shimmerAnim,
          },
        ]}
      />
    </View>
  );
};

export const SkeletonCard: React.FC = () => (
  <View style={styles.card}>
    <View style={styles.cardHeader}>
      <Skeleton width={60} height={60} borderRadius={12} />
      <View style={styles.cardInfo}>
        <Skeleton width={150} height={16} />
        <Skeleton width={100} height={12} style={{ marginTop: 8 }} />
      </View>
      <Skeleton width={24} height={24} borderRadius={12} />
    </View>
    <Skeleton width="100%" height={1} style={{ marginVertical: 16 }} />
    <View style={styles.cardContent}>
      <Skeleton width="100%" height={12} />
      <Skeleton width="80%" height={12} style={{ marginTop: 8 }} />
      <Skeleton width="60%" height={12} style={{ marginTop: 8 }} />
    </View>
  </View>
);

export const SkeletonList: React.FC<{ items?: number }> = ({ items = 5 }) => (
  <View>
    {Array.from({ length: items }).map((_, index) => (
      <View key={index} style={styles.listItem}>
        <Skeleton width={40} height={40} borderRadius={20} />
        <View style={styles.listContent}>
          <Skeleton width={120} height={14} />
          <Skeleton width={80} height={10} style={{ marginTop: 6 }} />
        </View>
        <Skeleton width={60} height={12} />
      </View>
    ))}
  </View>
);

export const SkeletonTable: React.FC<{ rows?: number }> = ({ rows = 5 }) => (
  <View>
    {/* Header */}
    <View style={styles.tableHeader}>
      <Skeleton width={80} height={16} />
      <Skeleton width={100} height={16} />
      <Skeleton width={60} height={16} />
      <Skeleton width={40} height={16} />
    </View>
    {/* Rows */}
    {Array.from({ length: rows }).map((_, index) => (
      <View key={index} style={styles.tableRow}>
        <Skeleton width={70} height={14} />
        <Skeleton width={90} height={14} />
        <Skeleton width={50} height={14} />
        <Skeleton width={30} height={14} />
      </View>
    ))}
  </View>
);

// A bordered card in the app's surface colour, so detail/form skeletons look
// like the real cards they stand in for (in light and dark theme).
const SkeletonBox: React.FC<{ children: React.ReactNode; style?: any }> = ({ children, style }) => {
  const { theme } = useTheme();
  return (
    <View style={[styles.box, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }, style]}>
      {children}
    </View>
  );
};

/** Detail pages (Store / Recce / Installation / User details, Recce review). */
export const SkeletonDetail: React.FC = () => (
  <View style={{ gap: 14 }}>
    {/* Hero */}
    <SkeletonBox>
      <View style={styles.cardHeader}>
        <Skeleton width={44} height={44} borderRadius={12} />
        <View style={styles.cardInfo}>
          <Skeleton width={90} height={10} />
          <Skeleton width="70%" height={18} style={{ marginTop: 8 }} />
          <Skeleton width="50%" height={11} style={{ marginTop: 8 }} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
        <Skeleton width={110} height={24} borderRadius={12} />
        <Skeleton width={80} height={24} borderRadius={12} />
      </View>
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
        {[1, 2, 3].map((k) => (
          <View key={k} style={{ flex: 1 }}>
            <Skeleton width="100%" height={52} borderRadius={12} />
          </View>
        ))}
      </View>
    </SkeletonBox>
    {/* Timeline / info rows */}
    <SkeletonBox>
      <Skeleton width={110} height={14} />
      {[1, 2, 3].map((k) => (
        <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14 }}>
          <Skeleton width={22} height={22} borderRadius={11} />
          <View style={{ flex: 1 }}>
            <Skeleton width="55%" height={12} />
            <Skeleton width="30%" height={10} style={{ marginTop: 6 }} />
          </View>
        </View>
      ))}
    </SkeletonBox>
    {/* Photo / board cards */}
    {[1, 2].map((k) => (
      <SkeletonBox key={k} style={{ padding: 0, overflow: 'hidden' }}>
        <Skeleton width="100%" height={180} borderRadius={0} />
        <View style={{ padding: 14, gap: 8 }}>
          <Skeleton width="45%" height={14} />
          <Skeleton width="70%" height={11} />
        </View>
      </SkeletonBox>
    ))}
  </View>
);

/** Forms (Recce / Installation submission). */
export const SkeletonForm: React.FC = () => (
  <View style={{ gap: 14 }}>
    <SkeletonBox>
      <Skeleton width="60%" height={18} />
      <Skeleton width="35%" height={11} style={{ marginTop: 8 }} />
    </SkeletonBox>
    {[1, 2, 3].map((k) => (
      <SkeletonBox key={k}>
        <Skeleton width={130} height={14} />
        <Skeleton width="100%" height={44} borderRadius={12} style={{ marginTop: 12 }} />
        <Skeleton width="100%" height={44} borderRadius={12} style={{ marginTop: 10 }} />
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
          <Skeleton width={84} height={84} borderRadius={12} />
          <Skeleton width={84} height={84} borderRadius={12} />
        </View>
      </SkeletonBox>
    ))}
    <Skeleton width="100%" height={52} borderRadius={14} />
  </View>
);

export const PageSkeleton: React.FC<{ type?: 'dashboard' | 'list' | 'table' | 'detail' | 'form' }> = ({ 
  type = 'dashboard' 
}) => {
  const { darkMode, theme } = useTheme();
  
  const colors = {
    bg: darkMode ? '#0F172A' : '#FFFFFF',
  };

  if (type === 'detail' || type === 'form') {
    return (
      <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
        {type === 'detail' ? <SkeletonDetail /> : <SkeletonForm />}
      </View>
    );
  }

  if (type === 'dashboard') {
    return (
      <View style={[styles.container, { backgroundColor: colors.bg }]}>
        {/* Stats Cards */}
        <View style={styles.statsRow}>
          {[1, 2, 3].map((item) => (
            <View key={item} style={styles.statCard}>
              <Skeleton width={40} height={40} borderRadius={8} />
              <Skeleton width={60} height={12} style={{ marginTop: 8 }} />
              <Skeleton width={40} height={16} style={{ marginTop: 4 }} />
            </View>
          ))}
        </View>
        
        {/* Main Cards */}
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </View>
    );
  }

  if (type === 'table') {
    return (
      <View style={[styles.container, { backgroundColor: colors.bg }]}>
        <SkeletonTable rows={8} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <SkeletonList items={8} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
  },
  box: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
  },
  card: {
    padding: 16,
    marginBottom: 16,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cardInfo: {
    flex: 1,
    marginLeft: 12,
  },
  cardContent: {
    marginTop: 8,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  listContent: {
    flex: 1,
    marginLeft: 12,
  },
  tableHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  tableRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  statCard: {
    flex: 1,
    alignItems: 'center',
    padding: 16,
    marginHorizontal: 4,
  },
});

export default PageSkeleton;