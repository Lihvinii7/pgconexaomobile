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