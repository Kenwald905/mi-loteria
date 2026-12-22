import { useEffect, useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, Share, Text, TextInput, View, StyleSheet } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { TIPOS, OFICIAL, cargar, guardar, fecha, recordar, cancelar } from './lib';

// Fuente provisional NO oficial (datos de RTVE): github.com/pclemente/NumerosLoteriaNavidad
const FUENTE = 'https://api-loteria.pabloclementeperez.com/output/LoteriaNavidad.json';

const euros = (n) => n.toFixed(2).replace('.', ',') + ' €';

const neto = (porDecimo, importe) => {
  const parte = importe / 20;
  return (porDecimo - Math.max(0, porDecimo - 40000) * 0.2) * parte;
};

const Provisional = ({ x, res }) => {
  if (!res || res.status === 0) return <Text style={s.estado}>Pendiente: aún sin resultados</Text>;
  // La fuente da euros por serie; un décimo cobra la décima parte
  const p = Number(res.data[String(Number(x.num))] || 0) / 10;
  if (!p) return <Text style={s.estado}>{res.status === 1 ? 'Sin premio por ahora (sorteo en curso)' : 'No premiado (provisional)'}</Text>;
  return (
    <View style={s.neto}>
      <Text style={s.texto}>Premiado (provisional): {euros(p * x.importe / 20)} brutos</Text>
      <Text style={s.netoT}>Te quedarían {euros(neto(p, x.importe))}</Text>
    </View>
  );
};

const Boton = ({ t, onPress, suave }) => (
  <Pressable onPress={onPress} style={({ pressed }) => [s.btn, suave && s.suave, pressed && { opacity: 0.7 }]}>
    <Text style={[s.btnT, suave && { color: VERDE }]}>{t}</Text>
  </Pressable>
);

// Gravamen: 20 % sobre lo que pase de 40.000 € por décimo, repartido según tu parte
const leer = (t) => Number(String(t).replace(/\./g, '').replace(',', '.'));

const Premio = ({ x, onGuardar }) => {
  const [premio, setPremio] = useState(x.premio ? String(x.premio).replace('.', ',') : '');
  const [precio, setPrecio] = useState(String(x.precio || (x.tipo === 'Nacional' ? '' : 20)).replace('.', ','));
  const p = leer(premio), c = leer(precio);
  const ok = p > 0 && c > 0;
  const parte = ok ? x.importe / c : 0;
  const impuesto = ok ? Math.max(0, p - 40000) * 0.2 * parte : 0;
  return (
    <View style={{ gap: 8 }}>
      <Text style={s.gris}>¿Te ha tocado? Premio bruto de un décimo completo (€)</Text>
      <TextInput style={s.input} value={premio} onChangeText={setPremio} keyboardType="decimal-pad" />
      <Text style={s.gris}>Precio del décimo (€)</Text>
      <TextInput style={s.input} value={precio} onChangeText={setPrecio} keyboardType="decimal-pad" />
      {ok && (
        <View style={s.neto}>
          <Text style={s.texto}>Tu parte bruta: {euros(p * parte)}</Text>
          <Text style={s.texto}>Impuestos: {euros(impuesto)}</Text>
          <Text style={s.netoT}>Te quedan {euros(p * parte - impuesto)}</Text>
          <Text style={s.gris}>Estimación con el premio que has escrito. Compruébalo en SELAE.</Text>
        </View>
      )}
      <Boton suave t="Guardar premio" onPress={() => onGuardar(ok ? p : null, ok ? c : null)} />
    </View>
  );
};

export default function App() {
  const [lista, setLista] = useState(null);
  const [alta, setAlta] = useState(false);
  const [nums, setNums] = useState('');
  const [tipo, setTipo] = useState('El Niño');
  const [dia, setDia] = useState('06/01/2027');
  const [imp, setImp] = useState('20');
  const [nota, setNota] = useState('');
  const [res, setRes] = useState(null);
  const [aviso, setAviso] = useState('');

  const comprobar = async () => {
    setAviso('Comprobando…');
    const ctrl = new AbortController();
    const corte = setTimeout(() => ctrl.abort(), 15000);
    try {
      const r = await fetch(FUENTE + '?t=' + Date.now(), { signal: ctrl.signal });
      const data = await r.json();
      if (!r.ok || data.year !== '2026') throw new Error();
      setRes({ data, status: Number(data.status), hora: new Date().toLocaleTimeString('es-ES') });
      setAviso('');
    } catch {
      setAviso('No se pudo comprobar. Revisa la conexión y vuelve a intentarlo.');
    } finally { clearTimeout(corte); }
  };

  useEffect(() => {
    comprobar();
    const cada = setInterval(comprobar, 180000);
    return () => clearInterval(cada);
  }, []);

  useEffect(() => {
    cargar().then(setLista).catch(() => Alert.alert('Error', 'No se pudieron leer tus décimos. Cierra y vuelve a abrir la app.'));
  }, []);

  const persistir = async (l) => {
    try { await guardar(l); setLista(l); return true; }
    catch { Alert.alert('Error', 'No se pudo guardar.'); return false; }
  };

  const anadir = async () => {
    const n = nums.split(/[\s,;]+/).filter(Boolean);
    const d = fecha(dia);
    const importe = Number(imp.replace(',', '.'));
    if (!n.length || n.some((x) => !/^\d{5}$/.test(x))) return Alert.alert('Revisa el número', 'Cada número debe tener 5 cifras.');
    if (!d) return Alert.alert('Revisa la fecha', 'Usa el formato DD/MM/AAAA.');
    if (!(importe > 0)) return Alert.alert('Revisa el importe', 'Escribe cuánto juegas.');
    let aviso = null;
    try { aviso = await recordar(tipo, d); } catch {}
    const nuevos = n.map((num, i) => ({ id: Date.now() + '-' + i, num, tipo, dia, importe, nota, aviso }));
    if (await persistir([...nuevos, ...lista])) { setNums(''); setNota(''); setAlta(false); }
  };

  const borrar = (x) => Alert.alert('Eliminar décimo', x.num, [
    { text: 'Cancelar' },
    { text: 'Eliminar', style: 'destructive', onPress: async () => {
      const resto = lista.filter((y) => y.id !== x.id);
      if (await persistir(resto) && !resto.some((y) => y.aviso === x.aviso)) cancelar(x.aviso);
    } },
  ]);

  if (!lista) return null;
  const total = lista.reduce((a, x) => a + x.importe, 0);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={s.fondo}>
        <StatusBar style="dark" />
        <ScrollView contentContainerStyle={s.cont} keyboardShouldPersistTaps="handled">
          <Text style={s.titulo}>Mi Lotería</Text>
          <View style={s.resumen}>
            <Text style={s.grande}>{lista.length}</Text>
            <Text style={s.claro}>décimos guardados, {euros(total)} jugados</Text>
          </View>
          <Boton t={alta ? 'Cerrar' : 'Añadir décimos'} onPress={() => setAlta(!alta)} />
          {alta && (
            <View style={s.card}>
              <View style={s.fila}>
                {TIPOS.map((t) => <Boton key={t} t={t} suave={t !== tipo} onPress={() => {
                  setTipo(t);
                  if (t === 'Navidad') setDia('22/12/2026');
                  if (t === 'El Niño') setDia('06/01/2027');
                }} />)}
              </View>
              <Text style={s.gris}>Números (separa varios con espacios)</Text>
              <TextInput style={s.input} value={nums} onChangeText={setNums} keyboardType="phone-pad" multiline />
              <Text style={s.gris}>Fecha del sorteo</Text>
              <TextInput style={s.input} value={dia} onChangeText={setDia} />
              <Text style={s.gris}>Importe jugado por número (€)</Text>
              <TextInput style={s.input} value={imp} onChangeText={setImp} keyboardType="decimal-pad" />
              <Text style={s.gris}>Nota (opcional)</Text>
              <TextInput style={s.input} value={nota} onChangeText={setNota} />
              <Boton t="Guardar" onPress={anadir} />
            </View>
          )}
          <Boton t="Comprobar Navidad ahora" onPress={comprobar} />
          <Text style={s.gris}>
            {aviso || (res ? 'Última comprobación: ' + res.hora : '')}{'\n'}Resultados provisionales, fuente no oficial (datos de RTVE). Confirma en SELAE.
          </Text>
          {!lista.length && <Text style={s.gris}>Aún no tienes décimos. Añade el primero.</Text>}
          {lista.map((x) => (
            <View key={x.id} style={s.card}>
              <Text style={s.num}>{x.num}</Text>
              <Text style={s.texto}>{x.tipo}, {x.dia}, {euros(x.importe)}</Text>
              {!!x.nota && <Text style={s.gris}>{x.nota}</Text>}
              {x.tipo === 'Navidad' ? <Provisional x={x} res={res} /> : <><Text style={s.estado}>Pendiente de verificar</Text>
              <Premio x={x} onGuardar={async (premio, precio) => {
                if (await persistir(lista.map((y) => (y.id === x.id ? { ...y, premio, precio } : y))))
                  Alert.alert(premio ? 'Premio guardado' : 'Sin premio anotado');
              }} /></>}
              <Pressable onPress={() => borrar(x)}><Text style={s.gris}>Eliminar</Text></Pressable>
            </View>
          ))}
          <Boton suave t="Ver resultados oficiales (SELAE)" onPress={() => Linking.openURL(OFICIAL)} />
          {!!lista.length && <Boton suave t="Exportar mis décimos" onPress={() => Share.share({ message: JSON.stringify(lista, null, 2) })} />}
        </ScrollView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const VERDE = '#0F4D3A';
const s = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: '#F6F7F5' },
  cont: { padding: 20, gap: 14 },
  titulo: { fontSize: 28, fontWeight: '700', color: '#111' },
  resumen: { backgroundColor: VERDE, borderRadius: 24, padding: 24 },
  grande: { fontSize: 52, fontWeight: '700', color: '#E5C66A' },
  claro: { color: '#fff', fontSize: 16 },
  card: { backgroundColor: '#fff', borderRadius: 18, padding: 18, gap: 8 },
  fila: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  num: { fontSize: 36, fontWeight: '700', letterSpacing: 6, color: VERDE },
  texto: { fontSize: 16, color: '#222' },
  gris: { fontSize: 14, color: '#555' },
  estado: { color: '#7A5C00', fontWeight: '600' },
  neto: { backgroundColor: '#E3EFE8', borderRadius: 12, padding: 14, gap: 4 },
  netoT: { fontSize: 22, fontWeight: '700', color: VERDE },
  input: { borderWidth: 1, borderColor: '#CCD3CF', borderRadius: 12, padding: 12, fontSize: 18, color: '#111' },
  btn: { backgroundColor: VERDE, borderRadius: 14, padding: 14, alignItems: 'center' },
  suave: { backgroundColor: '#E3EFE8' },
  btnT: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
