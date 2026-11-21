import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Alert, Image, Modal, Animated } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { LinearGradient } from 'react-native-linear-gradient';
import { debugUserRoles, testModuleAccess } from '../utils/roleDebugger';
import {
  Home,
  Users,
  Shield,
  Store,
  Search,
  Wrench,
  Zap,
  Map,
  UserCheck,
  FileText,
  HelpCircle,
  BarChart3,
  TrendingUp,
  Bell,
  Sun,
  Moon,
  LogOut,
  X,
  CheckCircle,
  Building2,
  CreditCard
} from 'lucide-react-native';
import { hasAllPermissions, isBlockedForSubAdmin } from '../utils/roles';

const CustomDrawer = (props: any) => {
  const { logout, user } = useAuth();
  const { darkMode, toggleTheme } = useTheme();
  const insets = useSafeAreaInsets();
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const fadeAnim = new Animated.Value(0);

  // Use exact same permission logic as web portal
  const canView = (moduleName: string) => {
    console.log(`\n=== CHECKING PERMISSION FOR ${moduleName.toUpperCase()} ===`);
    console.log('User:', user?.name);
    console.log('User roles:', user?.roles?.map(r => ({ name: r.name, code: r.code })));
    
    if (!user || !user.roles || !Array.isArray(user.roles)) {
      console.log('❌ No user or roles found');
      return false;
    }

    // SUPER_ADMIN bypass - exact same check as web portal
    // Sub Admin never sees User Management, Role Management or Element Mapping
    if (isBlockedForSubAdmin(user, moduleName)) {
      return false;
    }

    // Otherwise Super Admin and Sub Admin see every module
    if (hasAllPermissions(user)) {
      console.log('✅ SUPER_ADMIN / SUB_ADMIN access granted');
      return true;
    }

    // Check if ANY role has view permission for this module - exact same logic as web portal
    const hasPermission = user.roles.some((role: any) => {
      console.log(`Checking role: ${role.name || role.code}`);
      const perms = role.permissions;
      if (!perms) {
        console.log('  - No permissions object found');
        return false;
      }
      const modulePerms = perms[moduleName];
      if (!modulePerms) {
        console.log(`  - No permissions for module '${moduleName}'`);
        return false;
      }
      const canViewModule = modulePerms.view === true;
      console.log(`  - Can view ${moduleName}: ${canViewModule}`);
      return canViewModule;
    });
    
    console.log(`Final result for ${moduleName}: ${hasPermission ? '✅ ALLOWED' : '❌ DENIED'}`);
    console.log('===============================================\n');
    return hasPermission;
  };

  // Navigation items with exact same modules as web portal
  const navigation = [
    { name: 'Dashboard', href: 'Dashboard', icon: Home, module: 'dashboard', alwaysShow: true },
    { name: 'Client Management', href: 'Clients', icon: UserCheck, module: 'clients' },
    { name: 'User Management', href: 'Users', icon: Users, module: 'users' },
    { name: 'Role Management', href: 'Roles', icon: Shield, module: 'roles' },
    { name: 'Store Operations', href: 'Stores', icon: Store, module: 'stores' },
    { name: 'Recce', href: 'Recce', icon: Search, module: 'recce' },
    { name: 'Installation', href: 'Installation', icon: Wrench, module: 'installation' },
    { name: 'Direct Installation', href: 'DirectInstallation', icon: Zap, module: 'stores' },
    { name: 'Element Mapping', href: 'Elements', icon: Map, module: 'elements' },
    { name: 'RFQ Generation', href: 'RFQ', icon: FileText, module: 'rfq' },
    { name: 'Enquiries', href: 'Enquiries', icon: HelpCircle, module: 'enquiries' },
    { name: 'Reports', href: 'Reports', icon: BarChart3, module: 'reports' }, // Removed alwaysShow to make it permission-based
  ];

  const handleLogout = () => {
    setShowLogoutModal(true);
  };

  const confirmLogout = async () => {
    setShowLogoutModal(false);
    showToastMessage('Logging out securely...');
    setTimeout(async () => {
      await logout();
      showToastMessage('Session ended successfully');
    }, 1000);
  };

  const showToastMessage = (message: string) => {
    setToastMessage(message);
    setShowToast(true);
    Animated.sequence([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }),
      Animated.delay(2000),
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }),
    ]).start(() => setShowToast(false));
  };

  return (
    <View style={[styles.container, { backgroundColor: darkMode ? '#1F2937' : '#fff' }]}>
      {/* Simplified Banking Header */}
      <LinearGradient
        colors={darkMode ? ['#1F2937', '#374151'] : ['#F6B21C', '#FECC00']}
        style={[styles.header, { paddingTop: insets.top + 16 }]}
      >
        {/* Dynamic Logo based on theme */}
        <View style={styles.logoContainer}>
          <Image
            source={require('../assets/images/logo.png')}
            style={[
              styles.logoImage,
              !darkMode && { tintColor: '#1F2937' } // Dark logo for light theme
            ]}
            resizeMode="contain"
          />
        </View>
        
        {/* Simple Tagline */}
        <Text style={[styles.tagline, { color: darkMode ? 'rgba(249,250,251,0.8)' : 'rgba(255,255,255,0.9)' }]}>
          Business Management Suite
        </Text>
      </LinearGradient>
      
      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {navigation.map((item, index) => {
          // Check permissions - only show if user has access or it's always shown
          const hasAccess = item.alwaysShow || canView(item.module);
          if (!hasAccess) return null;
          
          const IconComponent = item.icon;
          return (
            <TouchableOpacity 
              key={`${item.name}-${index}`}
              style={[styles.menuItem, { borderBottomColor: darkMode ? '#374151' : '#f0f0f0' }]}
              onPress={() => {
                try {
                  console.log('Navigating to:', item.href);
                  if (props.navigation?.navigate) {
                    props.navigation.navigate(item.href);
                  }
                  if (props.navigation?.closeDrawer) {
                    props.navigation.closeDrawer();
                  }
                } catch (error) {
                  console.error('Navigation error:', error);
                }
              }}
            >
              <IconComponent 
                size={20} 
                color={darkMode ? '#F9FAFB' : '#666'} 
                style={styles.menuIcon}
              />
              <Text style={[styles.menuText, { color: darkMode ? '#F9FAFB' : '#333' }]}>{item.name}</Text>
            </TouchableOpacity>
          );
        })}
        
        <TouchableOpacity 
          style={[styles.menuItem, { borderBottomColor: darkMode ? '#374151' : '#f0f0f0' }]}
          onPress={toggleTheme}
        >
          {darkMode ? (
            <Sun size={20} color="#F9FAFB" style={styles.menuIcon} />
          ) : (
            <Moon size={20} color="#666" style={styles.menuIcon} />
          )}
          <Text style={[styles.menuText, { color: darkMode ? '#F9FAFB' : '#333' }]}>
            {darkMode ? 'Light Mode' : 'Dark Mode'}
          </Text>
        </TouchableOpacity>
      </ScrollView>
      
      <View style={[styles.footer, { borderTopColor: darkMode ? '#374151' : '#f0f0f0' }]}>
        <TouchableOpacity style={[styles.logoutButton, { backgroundColor: darkMode ? '#374151' : '#F6B21C' }]} onPress={handleLogout}>
          <Text style={styles.logoutText}>Logout</Text>
        </TouchableOpacity>
      </View>

      {/* Banking-themed Logout Modal */}
      <Modal
        visible={showLogoutModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowLogoutModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.logoutModal, { backgroundColor: darkMode ? '#1F2937' : '#fff' }]}>
            <LinearGradient
              colors={['#F6B21C', '#FECC00']}
              style={styles.modalHeader}
            >
              <View style={styles.securityIcon}>
                <LogOut size={24} color="#fff" />
              </View>
              <Text style={styles.modalTitle}>Secure Logout</Text>
              <TouchableOpacity 
                style={styles.closeButton}
                onPress={() => setShowLogoutModal(false)}
              >
                <X size={20} color="#fff" />
              </TouchableOpacity>
            </LinearGradient>
            
            <View style={styles.modalContent}>
              <Text style={[styles.modalMessage, { color: darkMode ? '#F9FAFB' : '#374151' }]}>
                You are about to end your secure session.
              </Text>
              <Text style={[styles.modalSubMessage, { color: darkMode ? '#9CA3AF' : '#6B7280' }]}>
                All your data will be safely stored and encrypted.
              </Text>
              
              <View style={styles.modalButtons}>
                <TouchableOpacity 
                  style={[styles.cancelButton, { borderColor: darkMode ? '#374151' : '#E5E7EB' }]}
                  onPress={() => setShowLogoutModal(false)}
                >
                  <Text style={[styles.cancelButtonText, { color: darkMode ? '#9CA3AF' : '#6B7280' }]}>Stay Logged In</Text>
                </TouchableOpacity>
                
                <TouchableOpacity 
                  style={styles.confirmButton}
                  onPress={confirmLogout}
                >
                  <LinearGradient
                    colors={['#DC2626', '#B91C1C']}
                    style={styles.confirmButtonGradient}
                  >
                    <LogOut size={16} color="#fff" />
                    <Text style={styles.confirmButtonText}>End Session</Text>
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* Banking Toast */}
      {showToast && (
        <Animated.View 
          style={[styles.toast, { opacity: fadeAnim }]}
        >
          <LinearGradient
            colors={['#10B981', '#059669']}
            style={styles.toastGradient}
          >
            <CheckCircle size={16} color="#fff" />
            <Text style={styles.toastText}>{toastMessage}</Text>
          </LinearGradient>
        </Animated.View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    paddingBottom: 20,
    paddingHorizontal: 20,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 8,
  },
  logoContainer: {
    marginBottom: 8,
    alignItems: 'center',
  },
  logoImage: {
    width: 160,
    height: 40,
  },
  tagline: {
    fontSize: 12,
    fontWeight: '500',
    letterSpacing: 0.5,
    textAlign: 'center',
  },
  content: {
    flex: 1,
    paddingTop: 8,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 18,
    paddingHorizontal: 24,
    marginHorizontal: 12,
    marginVertical: 2,
    borderRadius: 12,
    backgroundColor: 'transparent',
  },
  menuIcon: {
    marginRight: 16,
    width: 24,
  },
  menuText: {
    fontSize: 16,
    color: '#333',
    fontWeight: '600',
    flex: 1,
    letterSpacing: 0.1,
  },
  footer: {
    padding: 20,
    paddingBottom: 32,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
  logoutButton: {
    backgroundColor: '#F6B21C',
    paddingVertical: 18,
    paddingHorizontal: 24,
    borderRadius: 16,
    alignItems: 'center',
    shadowColor: '#F6B21C',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  logoutText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  logoutModal: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.4,
    shadowRadius: 24,
    elevation: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 24,
    paddingBottom: 20,
  },
  securityIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  modalTitle: {
    flex: 1,
    color: '#fff',
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  modalContent: {
    padding: 28,
  },
  modalMessage: {
    fontSize: 17,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 10,
    lineHeight: 24,
  },
  modalSubMessage: {
    fontSize: 15,
    textAlign: 'center',
    marginBottom: 28,
    lineHeight: 22,
  },
  modalButtons: {
    flexDirection: 'row',
    gap: 16,
  },
  cancelButton: {
    flex: 1,
    paddingVertical: 16,
    borderRadius: 16,
    borderWidth: 2,
    alignItems: 'center',
  },
  cancelButtonText: {
    fontSize: 15,
    fontWeight: '600',
  },
  confirmButton: {
    flex: 1,
    borderRadius: 16,
    overflow: 'hidden',
  },
  confirmButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    gap: 10,
  },
  confirmButtonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
  },
  toast: {
    position: 'absolute',
    top: 80,
    left: 24,
    right: 24,
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 12,
  },
  toastGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 18,
    paddingHorizontal: 24,
    gap: 14,
  },
  toastText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '600',
    flex: 1,
  },
});

export default CustomDrawer;