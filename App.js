import React, { useState, useEffect, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { 
  StyleSheet, 
  Text, 
  View, 
  Image, 
  ScrollView, 
  TouchableOpacity, 
  SafeAreaView, 
  TextInput,
  Modal,
  ActivityIndicator, 
  Alert,
  Dimensions,
  Linking
} from 'react-native';

// Navegação
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

// Ícones
import { 
  ClipboardList, 
  Trophy, 
  Shuffle, 
  BookOpen, 
  Save, 
  UserPlus, 
  Users,
  Gift,
  Send
} from 'lucide-react-native';

// Configuração do Banco
import { supabase } from './supabase';

// Bibliotecas de Imagem e Upload
import * as ImagePicker from 'expo-image-picker';
import { decode } from 'base64-arraybuffer';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// --- COMPONENTE DA TELA DE CHAMADA ---
function ChamadaScreen() {
  const [membros, setMembros] = useState([]);
  const [loading, setLoading] = useState(true);
  const [novoNome, setNovoNome] = useState('');
  const [modalVisivel, setModalVisivel] = useState(false);
  const [membroSelecionado, setMembroSelecionado] = useState(null);
  const [valorRetirar, setValorRetirar] = useState('');

  const membrosRef = useRef(membros);

  useEffect(() => {
    membrosRef.current = membros;
  }, [membros]);

  const fetchMembros = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('membros')
        .select('nome, avatar_url, foto_url')
        .neq('participa_pg', false)
        .order('nome');
      if (error) throw error;
      
      const listaFormatada = data.map((m) => ({
        nome: m.nome,
        avatar_url: m.avatar_url || m.foto_url,
        vis: false, vol: false, pre: false, pon: false, din: false
      }));
      setMembros(listaFormatada);
    } catch (error) {
      console.error(error.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchMembros(); }, []);

  const togglePonto = (nome, campo) => {
    setMembros(prev => prev.map(m => m.nome === nome ? { ...m, [campo]: !m[campo] } : m));
  };

  const adicionarMembroManual = async () => {
    const nomeLimpo = novoNome.trim();
    if (nomeLimpo === '') return;

    try {
      const { error } = await supabase
        .from('membros')
        .insert([{
          nome: nomeLimpo,
          pontos: 0,
          pontos_trimestre: 0,
          participa_pg: true,
          participa_es: false
        }]);

      if (error) throw error;

      const novo = { nome: nomeLimpo, vis: false, vol: false, pre: false, pon: false, din: false };
      setMembros([novo, ...membros]);
      setNovoNome('');
      Alert.alert("Sucesso", `${nomeLimpo} adicionado apenas no PG!`);
    } catch (error) {
      Alert.alert("Erro ao cadastrar", error.message || "Não foi possível salvar o novo membro no servidor.");
      console.error(error);
    }
  };

  // --- FUNÇÃO QUE SALVA A RETIRADA NO BANCO DE DADOS ---
  const executarRetiradaDinamica = async (membroOriginal, valorParaSubtrair) => {
    try {
      const { data, error: fetchError } = await supabase
        .from('membros')
        .select('pontos')
        .eq('nome', membroOriginal.nome)
        .single();

      if (fetchError || !data) throw new Error("Erro ao buscar pontos reais");

      const pontosReais = Number(data.pontos);
      const novoTotal = pontosReais >= valorParaSubtrair ? pontosReais - valorParaSubtrair : 0;

      const { error: updateError } = await supabase
        .from('membros')
        .update({ pontos: novoTotal })
        .eq('nome', membroOriginal.nome);

      if (updateError) throw updateError;

      setMembros(prev => prev.map(m => 
        m.nome === membroOriginal.nome ? { ...m, pontos: novoTotal } : m
      ));

      Alert.alert("Sucesso", "Pontos retirados com precisão!");
    } catch (err) {
      Alert.alert("Erro Crítico", err.message);
    }
  };

  const mostrarOpcoesMembro = (membro) => {
    Alert.alert(
      "Gerenciar " + membro.nome,
      "Escolha uma ação:",
      [
        { text: "Cancelar", style: "cancel" },
        { 
          text: "🔢 Retirar Pontos", 
          onPress: () => {
            setMembroSelecionado(membro);
            setModalVisivel(true);
          } 
        },
        { 
          text: "🗑️ Excluir Permanente", 
          style: "destructive", 
          onPress: () => confirmarExclusao(membro.nome) 
        }
      ]
    );
  };

  const confirmarRetiradaModal = () => {
    const num = parseInt(valorRetirar);
    if (!isNaN(num) && num > 0) {
      executarRetiradaDinamica(membroSelecionado, num);
      setModalVisivel(false);
      setValorRetirar('');
    } else {
      Alert.alert("Erro", "Digite um número válido.");
    }
  };

  const confirmarExclusao = async (nome) => {
    try {
      const { data, error } = await supabase
        .from('membros')
        .delete()
        .eq('nome', nome)
        .select();

      if (error) throw error;
      if (!data || data.length === 0) {
        throw new Error("Nenhum registro excluído no servidor (verifique as permissões RLS).");
      }

      setMembros(prev => prev.filter(m => m.nome !== nome));
      Alert.alert("Sucesso", "Membro removido do servidor.");
    } catch (error) {
      Alert.alert("Erro ao remover", error.message || "Não foi possível remover.");
      console.error(error);
    }
  };
   
  const salvarSincronizar = async () => {
    setLoading(true);
    
    const dadosParaSalvar = membros.map(m => ({
      nome: m.nome,
      pontos: (m.vis ? 20 : 0) + (m.vol ? 10 : 0) + (m.pre ? 5 : 0) + (m.pon ? 3 : 0) + (m.din ? 2 : 0)
    }));

    try {
      await AsyncStorage.setItem('@cache_chamada', JSON.stringify(dadosParaSalvar));

      for (const m of dadosParaSalvar) {
        const { data, error: fetchError } = await supabase
          .from('membros')
          .select('pontos')
          .eq('nome', m.nome)
          .single();

        if (fetchError) throw fetchError;

        const pontosAtuais = data?.pontos || 0;
        const novosPontos = pontosAtuais + m.pontos;

        const { error: updateError } = await supabase
          .from('membros')
          .update({ pontos: novosPontos })
          .eq('nome', m.nome);

        if (updateError) throw updateError;
      }

      await AsyncStorage.removeItem('@cache_chamada');
      alert('Sincronizado com sucesso! O notebook já pode ler.');
    } catch (error) {
      console.error("Erro na sincronização:", error);
      alert('Sem conexão ou erro técnico! Os dados estão salvos NO CELULAR. Quando tiver internet, tente salvar novamente.');
    } finally {
      setLoading(false);
    }
  };

  const calcularTotal = (m) => 
    (m.vis ? 20 : 0) + 
    (m.vol ? 10 : 0) + 
    (m.pre ? 5 : 0) + 
    (m.pon ? 3 : 0) + 
    (m.din ? 2 : 0);

  const totalPresentes = membros.filter(m => m.pre).length;
  const totalPontosDia = membros.reduce((acc, m) => acc + calcularTotal(m), 0);

  const novoDia = () => {
    setMembros(prevMembros =>
      prevMembros.map(membro => ({
        ...membro,
        vis: false,
        vol: false,
        pre: false,
        pon: false,
        din: false
      }))
    );
  };

  const alterarFoto = async (nomeMembro) => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert("Acesso Negado", "Precisamos de permissão para acessar suas fotos.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
      base64: true,
    });

    if (!result.canceled) {
      try {
        const { base64 } = result.assets[0];
        const fileName = `avatar_${nomeMembro.replace(/\s/g, '_')}_${Date.now()}.jpg`;

        const { error: uploadError } = await supabase.storage
          .from('fotos-membros')
          .upload(fileName, decode(base64), { 
            contentType: 'image/jpeg',
            upsert: true 
          });

        if (uploadError) throw uploadError;

        const { data: urlData } = supabase.storage
          .from('fotos-membros')
          .getPublicUrl(fileName);

        const publicUrl = urlData.publicUrl;

        const { error: updateError } = await supabase
          .from('membros')
          .update({ avatar_url: publicUrl })
          .eq('nome', nomeMembro);

        if (updateError) throw updateError;

        Alert.alert("Sucesso!", "Foto atualizada!");
        fetchMembros(); 
      } catch (error) {
        console.error(error);
        Alert.alert("Erro", "Não foi possível carregar a foto.");
      }
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={{ paddingBottom: 150 }}>
        
        <View style={styles.header}>
          <Image source={require('./assets/logo_pg.png')} style={styles.logo} />
          <View style={styles.headerTexts}>
            <Text style={styles.headerTitle}>PG CONEXÃO JOVEM</Text>
            <Text style={styles.headerSub}>BUSCAR, RESGATAR, AMAR E ACOLHER</Text>
          </View>
          <Image 
            source={require('./assets/cruz.png')} 
            style={{ width: 65, height: 65, resizeMode: 'contain', marginLeft: 'auto' }} 
          />
        </View>

        <View style={{ flexDirection: 'row', paddingHorizontal: 20, gap: 10, marginBottom: 15 }}>
          <TextInput 
            placeholder="Novo membro ou convidado..." 
            placeholderTextColor="#94a3b8"
            value={novoNome}
            onChangeText={setNovoNome}
            style={{ flex: 1, backgroundColor: '#0f172a', color: '#fff', borderRadius: 10, paddingHorizontal: 15, height: 50, borderWidth: 1, borderColor: '#1e293b' }}
          />
          <TouchableOpacity onPress={adicionarMembroManual} style={{ backgroundColor: '#22c55e', width: 60, borderRadius: 10, justifyContent: 'center', alignItems: 'center' }}>
             <UserPlus color="#fff" size={20} />
          </TouchableOpacity>
        </View>

        <View style={{flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20, marginBottom: 10}}>
           <Text style={styles.sectionTitle}>LISTA DE MEMBROS</Text>
           <TouchableOpacity onPress={novoDia}><Text style={{color: '#38bdf8', fontSize: 12}}>Limpar Tudo</Text></TouchableOpacity>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View>
            <View style={styles.tableHeader}>
              <Text style={[styles.col, { width: 140 }]}>NOME</Text>
              <Text style={[styles.colHeader, { width: 85 }]}>VISITANTE{"\n"}<Text style={{color: '#f97316'}}>+20</Text></Text>
              <Text style={[styles.colHeader, { width: 85 }]}>VOLTOU{"\n"}<Text style={{color: '#22c55e'}}>+10</Text></Text>
              <Text style={[styles.colHeader, { width: 85 }]}>PRESENÇA{"\n"}<Text style={{color: '#3b82f6'}}>+5</Text></Text>
              <Text style={[styles.colHeader, { width: 85 }]}>PONTUAL{"\n"}<Text style={{color: '#eab308'}}>+3</Text></Text>
              <Text style={[styles.colHeader, { width: 85 }]}>DINÂMICA{"\n"}<Text style={{color: '#a855f7'}}>+2</Text></Text>
              <Text style={[styles.col, { color: '#22c55e', width: 60 }]}>TOTAL</Text>
              <Text style={[styles.col, { width: 40 }]}></Text>
            </View>

            {membros.map((m, index) => (
              <View key={m.nome} style={[styles.tableRow, index % 2 === 0 && {backgroundColor: '#0f172a'}]}>
                
                <TouchableOpacity 
                  onPress={() => alterarFoto(m.nome)} 
                  style={{ flexDirection: 'row', alignItems: 'center', width: 140 }}
                >
                  <View style={styles.avatarContainer}>
                    {m.avatar_url ? (
                      <Image source={{ uri: m.avatar_url }} style={styles.avatarImage} />
                    ) : (
                      <Text style={{ color: '#fff', fontSize: 10 }}>📷</Text>
                    )}
                  </View>
                  <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 13, flex: 1 }} numberOfLines={1}>
                    {m.nome}
                  </Text>
                </TouchableOpacity>
                
                <TouchableOpacity onPress={() => togglePonto(m.nome, 'vis')} style={[styles.checkCell, { width: 85 }]}>
                  <View style={[styles.check, { borderColor: '#f97316' }, m.vis && {backgroundColor: '#f97316'}]} />
                </TouchableOpacity>

                <TouchableOpacity onPress={() => togglePonto(m.nome, 'vol')} style={[styles.checkCell, { width: 85 }]}>
                  <View style={[styles.check, { borderColor: '#22c55e' }, m.vol && {backgroundColor: '#22c55e'}]} />
                </TouchableOpacity>

                <TouchableOpacity onPress={() => togglePonto(m.nome, 'pre')} style={[styles.checkCell, { width: 85 }]}>
                  <View style={[styles.check, { borderColor: '#3b82f6' }, m.pre && {backgroundColor: '#3b82f6'}]} />
                </TouchableOpacity>

                <TouchableOpacity onPress={() => togglePonto(m.nome, 'pon')} style={[styles.checkCell, { width: 85 }]}>
                  <View style={[styles.check, { borderColor: '#eab308' }, m.pon && {backgroundColor: '#eab308'}]} />
                </TouchableOpacity>

                <TouchableOpacity onPress={() => togglePonto(m.nome, 'din')} style={[styles.checkCell, { width: 85 }]}>
                  <View style={[styles.check, { borderColor: '#a855f7' }, m.din && {backgroundColor: '#a855f7'}]} />
                </TouchableOpacity>

                <Text style={[styles.cell, { color: '#22c55e', width: 60, fontWeight: 'bold' }]}>{calcularTotal(m)}</Text>
                
                <View style={{ flexDirection: 'row', alignItems: 'center', width: 70, justifyContent: 'space-between' }}>
                  <TouchableOpacity 
                    onPress={() => mostrarOpcoesMembro(m)} 
                    style={{ width: 50, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Text style={{ color: '#ef4444', fontSize: 28, fontWeight: 'bold' }}>
                      ×
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        </ScrollView>

        <View style={styles.statsRow}>
           <View style={styles.statBox}><Text style={styles.statVal}>{totalPresentes}</Text><Text style={styles.statLabel}>PRESENTES</Text></View>
           <View style={styles.statBox}><Text style={styles.statVal}>{totalPontosDia}</Text><Text style={styles.statLabel}>PONTOS DIA</Text></View>
        </View>

        <TouchableOpacity
          onPress={novoDia}
          style={{
            width: '90%',
            position: 'absolute',
            bottom: 90,
            alignSelf: 'center',
            backgroundColor: '#f59e0b',
            paddingVertical: 12,
            borderRadius: 8,
            alignItems: 'center'
          }}
        >
          <Text style={{ color: '#fff', fontWeight: 'bold' }}>
            NOVO DIA
          </Text>
        </TouchableOpacity>

        <TouchableOpacity 
          onPress={salvarSincronizar} 
          style={[
            styles.floatBtnUpdate, 
            {
              width: '90%', 
              position: 'absolute',
              bottom: 20,
              alignSelf: 'center',
              marginTop: 0
            }
          ]}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Save size={24} color="#fff" />
              <Text style={{color: '#fff', fontWeight: 'bold', marginLeft: 10}}>
                SALVAR E SINCRONIZAR
              </Text>
            </>
          )}
        </TouchableOpacity>

        <Modal visible={modalVisivel} transparent animationType="fade">
          <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', alignItems: 'center' }}>
            <View style={{ backgroundColor: '#1e293b', padding: 25, borderRadius: 20, width: '80%', borderWidth: 1, borderColor: '#334155' }}>
              <Text style={{ color: '#fff', fontSize: 18, fontWeight: 'bold', marginBottom: 15 }}>Retirar Pontos</Text>
              <Text style={{ color: '#94a3b8', marginBottom: 10 }}>Quantos pontos tirar de {membroSelecionado?.nome}?</Text>
              
              <TextInput
                style={{ backgroundColor: '#0f172a', color: '#fff', padding: 15, borderRadius: 10, fontSize: 20, textAlign: 'center', marginBottom: 20, borderWidth: 1, borderColor: '#38bdf8' }}
                placeholder="0"
                placeholderTextColor="#475569"
                keyboardType="numeric"
                value={valorRetirar}
                onChangeText={setValorRetirar}
                autoFocus
              />

              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <TouchableOpacity onPress={() => setModalVisivel(false)} style={{ padding: 10 }}>
                  <Text style={{ color: '#94a3b8', fontWeight: 'bold' }}>CANCELAR</Text>
                </TouchableOpacity>
                
                <TouchableOpacity onPress={confirmarRetiradaModal} style={{ backgroundColor: '#38bdf8', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8 }}>
                  <Text style={{ color: '#000', fontWeight: 'bold' }}>CONFIRMAR</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      </ScrollView>
    </SafeAreaView>
  );
}

// --- TELA DE RANKING (PÓDIO) ---
function RankingScreen() {
  const [ranking, setRanking] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchRanking = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('membros')
        .select('nome, pontos, avatar_url, foto_url')
        .neq('participa_pg', false)
        .order('pontos', { ascending: false });

      if (error) throw error;
      if (data) {
        const formatados = data.map((item) => ({
          ...item,
          avatar_url: item.avatar_url || item.foto_url,
        }));
        setRanking(formatados);
      }
    } catch (err) {
      console.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchRanking(); }, []);

  const top3 = ranking.slice(0, 3);
  const demais = ranking.slice(3);

  const renderAvatar = (item, size, fontSize) => {
    if (!item) return null;

    return (
      <View style={{ width: '100%', height: '100%', justifyContent: 'center', alignItems: 'center' }}>
        {item.avatar_url ? (
          <Image 
            source={{ uri: item.avatar_url }} 
            style={styles.avatarImage} 
            key={item.avatar_url}
          />
        ) : (
          <Text style={{ color: '#fff', fontSize: fontSize, fontWeight: 'bold' }}>
            {item.nome?.charAt(0).toUpperCase()}
          </Text>
        )}
      </View>
    );
  };

  const zerarRankingAnual = () => {
    Alert.alert(
      "Zerar Ranking Anual",
      "Tem certeza que deseja zerar os pontos anuais do PG de todos os participantes? (Os pontos trimestrais da Escola Sabatina no portal não serão alterados.)",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Zerar Tudo",
          style: "destructive",
          onPress: async () => {
            setLoading(true);
            try {
              const { error } = await supabase
                .from('membros')
                .update({ pontos: 0 })
                .neq('nome', '');

              if (error) throw error;

              await fetchRanking();
              Alert.alert("Sucesso!", "Ranking anual zerado para a nova temporada!");
            } catch (err) {
              Alert.alert("Erro", "Não foi possível zerar o ranking: " + err.message);
            } finally {
              setLoading(false);
            }
          }
        }
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={{ paddingBottom: 150 }}>
        
        <View style={styles.header}>
          <Image source={require('./assets/logo_pg.png')} style={styles.logo} />
          <View style={styles.headerTexts}>
            <Text style={styles.headerTitle}>RANKING GERAL</Text>
            <Text style={styles.headerSub}>OS MELHORES DO PG CONEXÃO</Text>
          </View>
          <Image source={require('./assets/cruz.png')} style={{ width: 65, height: 65, resizeMode: 'contain', marginLeft: 'auto' }} />
        </View>

        {/* PÓDIO */}
        <View style={styles.podiumContainer}>
          {/* 2º LUGAR */}
          <View style={styles.podiumItem}>
            <View style={[styles.circlePodium, { borderColor: '#94a3b8', marginTop: 40 }]}>
              <View style={styles.avatarClip}>
                {renderAvatar(top3[1], 84, 30)}
              </View>
              <View style={styles.medalSilver}><Text style={{fontSize: 14}}>🥈</Text></View>
            </View>
            <Text style={styles.podiumName}>{top3[1]?.nome || '-'}</Text>
            <Text style={styles.podiumPoints}>{top3[1]?.pontos || 0} pts</Text>
          </View>

          {/* 1º LUGAR */}
          <View style={styles.podiumItem}>
            <View style={[styles.circlePodium, { borderColor: '#eab308', width: 110, height: 110, borderRadius: 55 }]}>
              <View style={styles.avatarClip}>
                {renderAvatar(top3[0], 104, 40)}
              </View>
              <View style={styles.medalGold}><Text style={{fontSize: 18}}>🥇</Text></View>
            </View>
            <Text style={[styles.podiumName, { fontSize: 16, color: '#eab308' }]}>{top3[0]?.nome || '-'}</Text>
            <Text style={styles.podiumPoints}>{top3[0]?.pontos || 0} pts</Text>
          </View>

          {/* 3º LUGAR */}
          <View style={styles.podiumItem}>
            <View style={[styles.circlePodium, { borderColor: '#b45309', marginTop: 40 }]}>
              <View style={styles.avatarClip}>
                {renderAvatar(top3[2], 84, 30)}
              </View>
              <View style={styles.medalBronze}><Text style={{fontSize: 14}}>🥉</Text></View>
            </View>
            <Text style={styles.podiumName}>{top3[2]?.nome || '-'}</Text>
            <Text style={styles.podiumPoints}>{top3[2]?.pontos || 0} pts</Text>
          </View>
        </View>

        {/* LISTA DEMAIS */}
        <View style={{ paddingHorizontal: 20, marginTop: 20 }}>
          {demais.map((item, index) => (
            <View key={index} style={styles.rankingRow}>
              <Text style={styles.rankingPos}>{index + 4}º</Text>
              
              <View style={styles.avatarContainer}>
                {item.avatar_url ? (
                  <Image source={{ uri: item.avatar_url }} style={styles.avatarImage} />
                ) : (
                  <Text style={{ color: '#fff', fontSize: 12 }}>{item.nome.charAt(0)}</Text>
                )}
              </View>

              <Text style={styles.rankingNome}>{item.nome}</Text>
              <Text style={styles.rankingPts}>{item.pontos} pts</Text>
            </View>
          ))}
        </View>

        <TouchableOpacity
          onPress={fetchRanking}
          style={[styles.floatBtnUpdate, { position: 'relative', bottom: 0, marginTop: 25, width: '80%', justifyContent: 'center' }]}
        >
           <Trophy color="#fff" size={20} />
           <Text style={{ color: '#fff', fontWeight: 'bold', marginLeft: 10 }}>ATUALIZAR LISTA</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={zerarRankingAnual}
          style={{
            backgroundColor: 'rgba(239, 68, 68, 0.15)',
            borderWidth: 1,
            borderColor: '#ef4444',
            paddingVertical: 13,
            borderRadius: 30,
            width: '80%',
            alignSelf: 'center',
            alignItems: 'center',
            marginTop: 12,
          }}
        >
          <Text style={{ color: '#ef4444', fontWeight: 'bold', fontSize: 13 }}>
            🔄 ZERAR RANKING ANUAL
          </Text>
        </TouchableOpacity>
        
      </ScrollView>
    </SafeAreaView>
  );
}

// --- TELA DE SORTEIO ---
function SorteioScreen() {
  const [modo, setModo] = useState('duplas'); // 'duplas' ou 'amigo'
  
  // --- ESTADOS DO SORTEIO DE DUPLAS ---
  const [membros, setMembros] = useState([]);
  const [selecionados, setSelecionados] = useState([]);
  const [duplas, setDuplas] = useState([]);
  const [nomeConvidado, setNomeConvidado] = useState('');

  // --- ESTADOS DO AMIGO SECRETO ---
  const [participantesAmigo, setParticipantesAmigo] = useState([]);
  const [novoPartNome, setNovoPartNome] = useState('');
  const [novoPartZap, setNovoPartZap] = useState('');
  const [sorteioGerado, setSorteioGerado] = useState([]);
  const [carregandoAmigo, setCarregandoAmigo] = useState(false);

  useEffect(() => {
    const carregarMembros = async () => {
      const { data } = await supabase.from('membros').select('nome, telefone').order('nome');
      if (data) {
        setMembros(data.map(m => m.nome));
        const comZap = data.filter(m => m.telefone && m.telefone.trim() !== '');
        setParticipantesAmigo(comZap);
      }
    };
    carregarMembros();
    carregarSorteioSalvo();
  }, []);

  const carregarSorteioSalvo = async () => {
    const { data } = await supabase
      .from('amigo_secreto')
      .select('id, participante, telefone, enviado')
      .order('participante');
    if (data) setSorteioGerado(data);
  };

  // --- FUNÇÕES DUPLAS ---
  const toggleSelecionar = (nome) => {
    setDuplas([]); 
    if (selecionados.includes(nome)) {
      setSelecionados(selecionados.filter(n => n !== nome));
    } else {
      setSelecionados([...selecionados, nome]);
    }
  };

  const adicionarConvidado = () => {
    if (nomeConvidado.trim() !== '') {
      setMembros(prev => [nomeConvidado, ...prev]);
      setSelecionados(prev => [nomeConvidado, ...prev]);
      setNomeConvidado('');
      setDuplas([]);
    }
  };

  const limparSelecao = () => {
    setSelecionados([]);
    setDuplas([]);
  };

  const realizarSorteio = () => {
    if (selecionados.length < 2) {
      alert("Selecione pelo menos 2 pessoas para o sorteio!");
      return;
    }
    let lista = [...selecionados].sort(() => Math.random() - 0.5);
    let resultado = [];
    let contadorPar = 1;

    while (lista.length > 0) {
      if (lista.length === 3) {
        const trio = lista.splice(0, 3);
        resultado.push(`Trio Final: ${trio.join(' & ')}`);
      } else if (lista.length >= 2) {
        const par = lista.splice(0, 2);
        resultado.push(`Par ${contadorPar}: ${par.join(' & ')}`);
        contadorPar++;
      } else {
        const sobra = lista.splice(0, 1);
        if (resultado.length > 0) {
          resultado[resultado.length - 1] = resultado[resultado.length - 1].replace("Par", "Trio Final") + ` & ${sobra}`;
        } else {
          resultado.push(`Individual: ${sobra}`);
        }
      }
    }
    setDuplas(resultado);
  };

  // --- FUNÇÕES AMIGO SECRETO (SIGILOSO) ---
  const adicionarParticipanteAmigo = () => {
    const telLimpo = novoPartZap.replace(/\D/g, '');
    if (!novoPartNome.trim() || telLimpo.length < 10) {
      Alert.alert("Atenção", "Digite o nome e o WhatsApp com DDD (ex: 81999999999).");
      return;
    }
    setParticipantesAmigo(prev => [{ nome: novoPartNome.trim(), telefone: telLimpo }, ...prev]);
    setNovoPartNome('');
    setNovoPartZap('');
  };

  const codificarSigilo = (nome) => {
    const texto = `PG_SEGREDO_${nome}`;
    return global.btoa ? global.btoa(unescape(encodeURIComponent(texto))) : texto;
  };

  const sortearAmigoSecreto = async () => {
    if (participantesAmigo.length < 3) {
      Alert.alert("Aviso", "Adicione pelo menos 3 pessoas com WhatsApp para o Amigo Secreto!");
      return;
    }

    setCarregandoAmigo(true);
    try {
      const embaralhados = [...participantesAmigo];
      for (let i = embaralhados.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [embaralhados[i], embaralhados[j]] = [embaralhados[j], embaralhados[i]];
      }

      const registros = embaralhados.map((pessoa, idx) => {
        const amigo = embaralhados[(idx + 1) % embaralhados.length];
        return {
          participante: pessoa.nome,
          telefone: pessoa.telefone,
          amigo_oculto: codificarSigilo(amigo.nome),
          enviado: false
        };
      });

      await supabase.from('amigo_secreto').delete().neq('participante', '');
      const { error } = await supabase.from('amigo_secreto').insert(registros);
      if (error) throw error;

      await carregarSorteioSalvo();
      Alert.alert("Sorteio Concluído! 🎁", "Ninguém sabe quem tirou quem. Agora toque em enviar no WhatsApp de cada participante!");
    } catch (err) {
      console.error(err);
      Alert.alert("Erro", "Não foi possível gerar o sorteio no servidor.");
    } finally {
      setCarregandoAmigo(false);
    }
  };

  const enviarLinkWhatsApp = async (item) => {
    const urlPagina = "https://lihvinii7.github.io/amigo-secreto-pg/";
    const linkUnico = `${urlPagina}?id=${item.id}`;

    const msg = `🎁 *AMIGO SECRETO - PG CONEXÃO JOVEM*\n\nOlá, *${item.participante}*! O sorteio já foi realizado.\n\nToque no link abaixo para descobrir quem você tirou (não mostre para ninguém!):\n${linkUnico}`;

    const numero = `55${item.telefone.replace(/\D/g, '')}`;
    const urlZap = `https://wa.me/${numero}?text=${encodeURIComponent(msg)}`;

    await Linking.openURL(urlZap);

    await supabase.from('amigo_secreto').update({ enviado: true }).eq('id', item.id);
    setSorteioGerado(prev => prev.map(p => p.id === item.id ? { ...p, enviado: true } : p));
  };

  const zerarSorteioAmigo = () => {
    Alert.alert(
      "Zerar Sorteio",
      "Tem certeza que deseja apagar o sorteio atual do Amigo Secreto?",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Zerar",
          style: "destructive",
          onPress: async () => {
            setCarregandoAmigo(true);
            try {
              const { error } = await supabase
                .from('amigo_secreto')
                .delete()
                .neq('participante', '');
              if (error) throw error;
              setSorteioGerado([]);
              Alert.alert("Pronto!", "O sorteio anterior foi apagado.");
            } catch (err) {
              Alert.alert("Erro", "Não foi possível zerar o sorteio no servidor.");
            } finally {
              setCarregandoAmigo(false);
            }
          }
        }
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={{ paddingBottom: 150 }}>
        {/* Cabeçalho */}
        <View style={styles.header}>
          <Image source={require('./assets/logo_pg.png')} style={styles.logo} />
          <View style={styles.headerTexts}>
            <Text style={styles.headerTitle}>
              {modo === 'duplas' ? 'SORTEIO DE DUPLAS' : 'AMIGO SECRETO'}
            </Text>
            <Text style={styles.headerSub}>
              {modo === 'duplas' ? 'SELECIONE QUEM ESTÁ PRESENTE' : 'SORTEIO 100% SIGILOSO VIA ZAP'}
            </Text>
          </View>
          <Image 
            source={require('./assets/cruz.png')} 
            style={{ width: 65, height: 65, resizeMode: 'contain', marginLeft: 'auto' }} 
          />
        </View>

        {/* Seletor de Modo */}
        <View style={{ flexDirection: 'row', marginHorizontal: 20, marginBottom: 15, backgroundColor: '#0f172a', borderRadius: 12, padding: 4, borderWidth: 1, borderColor: '#1e293b' }}>
          <TouchableOpacity 
            onPress={() => setModo('duplas')}
            style={{ flex: 1, paddingVertical: 10, borderRadius: 9, backgroundColor: modo === 'duplas' ? '#2563eb' : 'transparent', alignItems: 'center' }}
          >
            <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 13 }}>👥 Duplas / Trios</Text>
          </TouchableOpacity>

          <TouchableOpacity 
            onPress={() => setModo('amigo')}
            style={{ flex: 1, paddingVertical: 10, borderRadius: 9, backgroundColor: modo === 'amigo' ? '#a855f7' : 'transparent', alignItems: 'center' }}
          >
            <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 13 }}>🎁 Amigo Secreto</Text>
          </TouchableOpacity>
        </View>

        {modo === 'duplas' ? (
          <>
            <View style={{ padding: 20, flexDirection: 'row', gap: 10 }}>
              <TextInput 
                placeholder="Nome do Convidado..." 
                placeholderTextColor="#94a3b8"
                value={nomeConvidado}
                onChangeText={setNomeConvidado}
                style={{ flex: 1, backgroundColor: '#0f172a', color: '#fff', borderRadius: 10, paddingHorizontal: 15, height: 50, borderWidth: 1, borderColor: '#1e293b' }}
              />
              <TouchableOpacity 
                onPress={adicionarConvidado}
                style={{ backgroundColor: '#38bdf8', width: 50, borderRadius: 10, justifyContent: 'center', alignItems: 'center' }}
              >
                <UserPlus color="#020617" size={24} />
              </TouchableOpacity>
            </View>

            <Text style={styles.sectionTitle}>
              <Users size={16} color="#38bdf8"/> PRESENTES HOJE ({selecionados.length})
            </Text>
            
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 15 }}>
              {membros.map((nome) => (
                <View key={nome} style={{ position: 'relative' }}>
                  <TouchableOpacity 
                    onPress={() => toggleSelecionar(nome)}
                    style={{
                      backgroundColor: selecionados.includes(nome) ? '#2563eb' : '#0f172a',
                      paddingHorizontal: 15, paddingVertical: 8, borderRadius: 20, 
                      margin: 5, borderWidth: 1, borderColor: selecionados.includes(nome) ? '#38bdf8' : '#1e293b',
                      flexDirection: 'row', alignItems: 'center'
                    }}
                  >
                    <Text style={{ color: '#fff', fontSize: 13 }}>{nome}</Text>
                    <TouchableOpacity 
                      onPress={() => {
                        setMembros(prev => prev.filter(n => n !== nome));
                        setSelecionados(prev => prev.filter(n => n !== nome));
                      }}
                      style={{ marginLeft: 8, padding: 2 }}
                    >
                      <Text style={{ color: '#ef4444', fontWeight: 'bold', fontSize: 16 }}>×</Text>
                    </TouchableOpacity>
                  </TouchableOpacity>
                </View>
              ))}
            </View>

            {duplas.length > 0 && (
              <View style={{ padding: 20, marginTop: 20, backgroundColor: '#1e293b', margin: 15, borderRadius: 15 }}>
                <Text style={{ color: '#eab308', fontWeight: 'bold', marginBottom: 15, fontSize: 16 }}>🏆 DUPLAS OU TRIO FORMADAS:</Text>
                {duplas.map((dupla, index) => (
                  <View key={index} style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#334155' }}>
                    <Text style={{ color: '#fff', fontSize: 15 }}>
                      <Text style={{ color: '#38bdf8', fontWeight: 'bold' }}>{index + 1}º Par: </Text> {dupla}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            <TouchableOpacity 
              onPress={realizarSorteio} 
              style={[styles.floatBtnUpdate, { backgroundColor: '#eab308', width: '80%', position: 'relative', bottom: 0, marginTop: 30, marginBottom: 50, alignSelf: 'center', elevation: 0 }]}
            >
              <Shuffle size={24} color="#000" />
              <Text style={{ color: '#000', fontWeight: 'bold', marginLeft: 10, fontSize: 16 }}>SORTEAR AGORA</Text>
            </TouchableOpacity>

            {selecionados.length > 0 && (
              <TouchableOpacity 
                onPress={limparSelecao}
                style={{ alignSelf: 'center', marginTop: 15, padding: 10, backgroundColor: 'rgba(239, 68, 68, 0.1)', borderRadius: 10, width: '60%', alignItems: 'center' }}
              >
                <Text style={{ color: '#ef4444', fontWeight: 'bold' }}>❌ LIMPAR SELEÇÃO ({selecionados.length})</Text>
              </TouchableOpacity>
            )}
          </>
        ) : (
          <>
            <View style={{ paddingHorizontal: 20, gap: 10, marginBottom: 15 }}>
              <TextInput 
                placeholder="Nome do participante..." 
                placeholderTextColor="#94a3b8"
                value={novoPartNome}
                onChangeText={setNovoPartNome}
                style={{ backgroundColor: '#0f172a', color: '#fff', borderRadius: 10, paddingHorizontal: 15, height: 48, borderWidth: 1, borderColor: '#1e293b' }}
              />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <TextInput 
                  placeholder="WhatsApp com DDD (ex: 81999999999)" 
                  placeholderTextColor="#94a3b8"
                  keyboardType="phone-pad"
                  value={novoPartZap}
                  onChangeText={setNovoPartZap}
                  style={{ flex: 1, backgroundColor: '#0f172a', color: '#fff', borderRadius: 10, paddingHorizontal: 15, height: 48, borderWidth: 1, borderColor: '#1e293b' }}
                />
                <TouchableOpacity 
                  onPress={adicionarParticipanteAmigo}
                  style={{ backgroundColor: '#22c55e', width: 55, borderRadius: 10, justifyContent: 'center', alignItems: 'center' }}
                >
                  <UserPlus color="#fff" size={22} />
                </TouchableOpacity>
              </View>
            </View>

            <Text style={styles.sectionTitle}>PARTICIPANTES ({participantesAmigo.length})</Text>
            <View style={{ paddingHorizontal: 20, marginBottom: 15 }}>
              {participantesAmigo.map((p, idx) => (
                <View key={idx} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#0f172a', padding: 12, borderRadius: 10, marginBottom: 8, borderWidth: 1, borderColor: '#1e293b' }}>
                  <View>
                    <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 14 }}>{p.nome}</Text>
                    <Text style={{ color: '#94a3b8', fontSize: 12 }}>{p.telefone}</Text>
                  </View>
                  <TouchableOpacity onPress={() => setParticipantesAmigo(prev => prev.filter((_, i) => i !== idx))}>
                    <Text style={{ color: '#ef4444', fontWeight: 'bold', fontSize: 18, paddingHorizontal: 8 }}>×</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>

            <TouchableOpacity 
              onPress={sortearAmigoSecreto}
              disabled={carregandoAmigo}
              style={{ backgroundColor: '#a855f7', width: '85%', alignSelf: 'center', paddingVertical: 15, borderRadius: 30, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginBottom: 25 }}
            >
              {carregandoAmigo ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <>
                  <Gift size={22} color="#fff" />
                  <Text style={{ color: '#fff', fontWeight: 'bold', marginLeft: 10, fontSize: 15 }}>SORTEAR EM SIGILO</Text>
                </>
              )}
            </TouchableOpacity>

            {sorteioGerado.length > 0 && (
              <View style={{ paddingHorizontal: 20 }}>
                <Text style={{ color: '#38bdf8', fontWeight: 'bold', marginBottom: 10, fontSize: 14 }}>
                  📲 ENVIAR LINKS INDIVIDUAIS NO ZAP:
                </Text>
                {sorteioGerado.map((item) => (
                  <View key={item.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#1e293b', padding: 14, borderRadius: 12, marginBottom: 10 }}>
                    <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 15 }}>{item.participante}</Text>
                    <TouchableOpacity 
                      onPress={() => enviarLinkWhatsApp(item)}
                      style={{ backgroundColor: item.enviado ? '#16a34a' : '#2563eb', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, flexDirection: 'row', alignItems: 'center', gap: 6 }}
                    >
                      <Send size={14} color="#fff" />
                      <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 12 }}>
                        {item.enviado ? 'Enviado ✓' : 'Enviar Zap'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                ))}

                <TouchableOpacity
                  onPress={zerarSorteioAmigo}
                  style={{ backgroundColor: 'rgba(239, 68, 68, 0.15)', borderWidth: 1, borderColor: '#ef4444', paddingVertical: 12, borderRadius: 10, alignItems: 'center', marginTop: 10 }}
                >
                  <Text style={{ color: '#ef4444', fontWeight: 'bold', fontSize: 13 }}>
                    🗑️ ZERAR SORTEIO ANTERIOR
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

// --- TELA DE REGRAS ---
function RegrasScreen() {
  const regras = [
    { id: '1', titulo: 'VISITANTE', pontos: '+20', cor: '#f97316', desc: 'Pontuação para quem levar um amigo novo ao PG.' },
    { id: '2', titulo: 'VOLTOU', pontos: '+10', cor: '#22c55e', desc: 'Pontuação para o visitante que retornar na semana seguinte.' },
    { id: '3', titulo: 'PRESENÇA', pontos: '+5', cor: '#3b82f6', desc: 'Pontuação padrão para todos os membros presentes no PG, nos cultos de domingos, Culto Jovem, Cultos especiais.' },
    { id: '4', titulo: 'PONTUALIDADE', pontos: '+3', cor: '#eab308', desc: 'Para quem chegar no horário combinado do início.' },
    { id: '5', titulo: 'DINÂMICA', pontos: '+2', cor: '#a855f7', desc: 'Participação ativa nas atividades e dinâmicas do dia.' },
  ];

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={{ paddingBottom: 150 }}>
        
        <View style={styles.header}>
          <Image source={require('./assets/logo_pg.png')} style={styles.logo} />
          <View style={styles.headerTexts}>
            <Text style={styles.headerTitle}>REGRAS E PONTOS</Text>
            <Text style={styles.headerSub}>SISTEMA DE PONTUAÇÃO OFICIAL</Text>
          </View>
          <Image source={require('./assets/cruz.png')} style={{ width: 65, height: 65, resizeMode: 'contain', marginLeft: 'auto' }} />
        </View>

        <View style={{ paddingHorizontal: 20 }}>
          <Text style={[styles.sectionTitle, { marginBottom: 20 }]}>COMO FUNCIONA O RANKING?</Text>
          
          {regras.map((regra) => (
            <View key={regra.id} style={{ 
              backgroundColor: '#0f172a', 
              borderRadius: 15, 
              padding: 15, 
              marginBottom: 12, 
              borderLeftWidth: 5, 
              borderLeftColor: regra.cor,
              borderWidth: 1,
              borderColor: '#1e293b'
            }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
                <Text style={{ color: regra.cor, fontWeight: 'bold', fontSize: 16 }}>{regra.titulo}</Text>
                <View style={{ backgroundColor: regra.cor, paddingHorizontal: 10, paddingVertical: 2, borderRadius: 10 }}>
                  <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 14 }}>{regra.pontos}</Text>
                </View>
              </View>
              <Text style={{ color: '#94a3b8', fontSize: 13, lineHeight: 18 }}>{regra.desc}</Text>
            </View>
          ))}

          <View style={{ marginTop: 20, backgroundColor: '#1e293b', padding: 20, borderRadius: 15 }}>
            <Text style={{ color: '#38bdf8', fontWeight: 'bold', marginBottom: 10 }}>💡 DICA DO LÍDER</Text>
            <Text style={{ color: '#fff', fontSize: 14, fontStyle: 'italic' }}>
              "O objetivo maior não são os pontos, mas o crescimento do nosso PG e o acolhimento de cada vida!"
            </Text>
          </View>
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

// --- CONFIGURAÇÃO DAS ABAS ---
const Tab = createBottomTabNavigator();

export default function App() {
  return (
    <NavigationContainer>
      <Tab.Navigator
        screenOptions={{
          headerShown: false,
          tabBarStyle: { backgroundColor: '#020617', borderTopColor: '#1e293b', height: 70 },
          tabBarActiveTintColor: '#38bdf8',
          tabBarInactiveTintColor: '#94a3b8',
        }}
      >
        <Tab.Screen name="Chamada" component={ChamadaScreen} options={{ tabBarIcon: ({color}) => <ClipboardList color={color}/> }} />
        <Tab.Screen name="Sorteio" component={SorteioScreen} options={{ tabBarIcon: ({color}) => <Shuffle color={color}/> }} />
        <Tab.Screen name="Ranking" component={RankingScreen} options={{ tabBarIcon: ({color}) => <Trophy color={color}/> }} />
        <Tab.Screen name="Regras" component={RegrasScreen} options={{ tabBarIcon: ({color}) => <BookOpen color={color}/> }} />
      </Tab.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  // --- BASE E HEADER ---
  container: { flex: 1, backgroundColor: '#020617' },
  header: { flexDirection: 'row', padding: 20, alignItems: 'center', marginTop: 10 },
  logo: { width: 70, height: 70, resizeMode: 'contain' },
  headerTexts: { marginLeft: 15 },
  headerTitle: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  headerSub: { color: '#38bdf8', fontSize: 10, fontWeight: 'bold' },
  headerMission: { color: '#94a3b8', fontSize: 9 },
  sectionTitle: { color: '#fff', fontSize: 16, fontWeight: 'bold', marginLeft: 20, marginVertical: 15 },

  // --- TABELA DA CHAMADA ---
  tableHeader: { flexDirection: 'row', paddingHorizontal: 20, paddingBottom: 10 },
  colHeader: { width: 85, color: '#94a3b8', fontSize: 9, textAlign: 'center', fontWeight: 'bold' },
  col: { width: 60, color: '#94a3b8', fontSize: 10, textAlign: 'center' },
  tableRow: { flexDirection: 'row', paddingHorizontal: 20, paddingVertical: 12, alignItems: 'center' },
  cell: { color: '#fff', fontSize: 13, textAlign: 'center', width: 60 },
  checkCell: { width: 85, alignItems: 'center' },
  check: { width: 22, height: 22, borderRadius: 11, borderWidth: 1, borderColor: '#334155' },

  // --- AVATAR DA LISTA ---
  avatarContainer: { 
    width: 38, height: 38, borderRadius: 19, backgroundColor: '#1e293b', 
    justifyContent: 'center', alignItems: 'center', marginRight: 12, 
    overflow: 'hidden', borderWidth: 1, borderColor: '#334155'
  },
  avatarImage: { width: '100%', height: '100%', resizeMode: 'cover' },

  // --- PÓDIO DO RANKING ---
  podiumContainer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', marginVertical: 30, height: 230 },
  podiumItem: { alignItems: 'center', width: '33%' },
  circlePodium: { 
    width: 90, 
    height: 90, 
    borderRadius: 45, 
    borderWidth: 3, 
    justifyContent: 'center', 
    alignItems: 'center', 
    backgroundColor: '#0f172a',
    position: 'relative',
  },
  avatarClip: {
    width: '100%',
    height: '100%',
    borderRadius: 45,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  podiumName: { color: '#fff', fontSize: 14, fontWeight: 'bold', marginTop: 12, textAlign: 'center' },
  podiumPoints: { color: '#38bdf8', fontSize: 13, fontWeight: 'bold', marginTop: 4 }, 

  // --- MEDALHAS ---
  medalGold: { position: 'absolute', bottom: -5, right: -5, backgroundColor: '#fff', borderRadius: 15, width: 28, height: 28, justifyContent: 'center', alignItems: 'center', elevation: 8, zIndex: 10 },
  medalSilver: { position: 'absolute', bottom: -5, right: -5, backgroundColor: '#fff', borderRadius: 15, width: 28, height: 28, justifyContent: 'center', alignItems: 'center', elevation: 8, zIndex: 10 },
  medalBronze: { position: 'absolute', bottom: -5, right: -5, backgroundColor: '#fff', borderRadius: 15, width: 28, height: 28, justifyContent: 'center', alignItems: 'center', elevation: 8, zIndex: 10 },

  // --- LISTA DO RANKING ---
  rankingRow: { 
    flexDirection: 'row', backgroundColor: '#0f172a', padding: 15, 
    borderRadius: 12, marginBottom: 10, alignItems: 'center', marginHorizontal: 20 
  },
  rankingPos: { color: '#38bdf8', fontWeight: 'bold', width: 40, fontSize: 14 },
  rankingNome: { color: '#ffffff', flex: 1, fontWeight: 'bold', fontSize: 15 },
  rankingPts: { color: '#22c55e', fontWeight: 'bold', fontSize: 14 },

  // --- BOTÕES E STATUS ---
  statsRow: { flexDirection: 'row', justifyContent: 'space-between', padding: 20 },
  statBox: { backgroundColor: '#0f172a', width: '48%', padding: 15, borderRadius: 12, alignItems: 'center', borderLeftWidth: 3, borderLeftColor: '#38bdf8' },
  statVal: { color: '#fff', fontSize: 22, fontWeight: 'bold' },
  statLabel: { color: '#94a3b8', fontSize: 8, textAlign: 'center' },
  buttonRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20, marginBottom: 30 },
  btnSave: { backgroundColor: '#2563eb', flex: 1, height: 50, borderRadius: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  btnSync: { backgroundColor: '#16a34a', flex: 1, height: 50, borderRadius: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  btnText: { color: '#fff', fontWeight: 'bold', marginLeft: 10 },
  floatBtnUpdate: { position: 'absolute', bottom: 90, alignSelf: 'center', backgroundColor: '#2563eb', flexDirection: 'row', paddingHorizontal: 25, paddingVertical: 15, borderRadius: 30, elevation: 5, alignItems: 'center' }
});