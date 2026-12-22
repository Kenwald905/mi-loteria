import AsyncStorage from '@react-native-async-storage/async-storage';
import * as N from 'expo-notifications';

export const OFICIAL = 'https://www.loteriasyapuestas.es/es/resultados';
export const TIPOS = ['Navidad', 'El Niño', 'Nacional'];
const KEY = 'decimos';
export const cargar = async () => JSON.parse((await AsyncStorage.getItem(KEY)) || '[]');
export const guardar = (l) => AsyncStorage.setItem(KEY, JSON.stringify(l));

export function fecha(txt) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(txt.trim());
  if (!m) return null;
  const d = new Date(+m[3], m[2] - 1, +m[1], 15);
  return d.getDate() === +m[1] && d.getMonth() === m[2] - 1 ? d : null;
}

N.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

export async function recordar(tipo, date) {
  if (date <= new Date()) return null;
  await N.setNotificationChannelAsync('default', { name: 'Sorteos', importance: N.AndroidImportance.HIGH });
  if (!(await N.requestPermissionsAsync()).granted) return null;
  return N.scheduleNotificationAsync({
    content: { title: 'Sorteo de ' + tipo, body: 'Revisa tus décimos en los resultados oficiales.' },
    trigger: { type: N.SchedulableTriggerInputTypes.DATE, date, channelId: 'default' },
  });
}
export const cancelar = (id) => id && N.cancelScheduledNotificationAsync(id);
