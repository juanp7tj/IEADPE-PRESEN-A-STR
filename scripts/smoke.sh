#!/usr/bin/env bash
# Teste de fumaça. Uso: BASE=http://localhost:8787 ADMIN_EMAIL=.. ADMIN_PASSWORD=.. bash scripts/smoke.sh
B=${BASE:-http://localhost:8787}; A=/tmp/ebd_a.$$; P=/tmp/ebd_p.$$; ok=0; bad=0
J='content-type: application/json'
chk(){ if [ "$2" = "$3" ]; then echo "OK    $1"; ok=$((ok+1)); else echo "FALHA $1 (esperado $3, veio $2)"; bad=$((bad+1)); fi; }
code(){ curl -s -o /dev/null -w '%{http_code}' "$@"; }
chk "sem login bloqueia /api/data" "$(code "$B/api/data?t=students")" 401
chk "login errado" "$(code -X POST -H "$J" -d '{"email":"x@x.com","senha":"errada123"}' $B/api/login)" 401
chk "login admin" "$(code -c $A -X POST -H "$J" -d "{\"email\":\"$ADMIN_EMAIL\",\"senha\":\"$ADMIN_PASSWORD\"}" $B/api/login)" 200
chk "sessão /api/me" "$(code -b $A $B/api/me)" 200
chk "criar professor" "$(code -b $A -X POST -H "$J" -d '{"acao":"criar","nome":"Prof Teste","email":"prof@teste.com","senha":"senha12345","role":"professor"}' $B/api/usuarios)" 200
chk "cadastrar aluno" "$(code -b $A -X POST -H "$J" -d '{"t":"students","op":"set","id":"s_smoke","data":{"nome":"Aluno Teste","turma":"Jovens","tel":"","nasc":"","criado":"2026-11-29","arquivado":false}}' $B/api/data)" 200
chk "registrar presença" "$(code -b $A -X POST -H "$J" -d '{"t":"attendance","op":"set","id":"2026-11-29_s_smoke","data":{"sid":"s_smoke","date":"2026-11-29","status":"P"}}' $B/api/data)" 200
chk "consultar alunos" "$(curl -s -b $A "$B/api/data?t=students" | grep -c 'Aluno Teste')" 1
chk "login professor" "$(code -c $P -X POST -H "$J" -d '{"email":"prof@teste.com","senha":"senha12345"}' $B/api/login)" 200
chk "professor NÃO edita frequência salva" "$(code -b $P -X POST -H "$J" -d '{"t":"attendance","op":"set","id":"2026-11-29_s_smoke","data":{"sid":"s_smoke","date":"2026-11-29","status":"A"}}' $B/api/data)" 403
chk "professor NÃO altera configurações" "$(code -b $P -X POST -H "$J" -d '{"t":"settings","op":"set","id":"main","data":{}}' $B/api/data)" 403
chk "professor NÃO vê usuários" "$(code -b $P $B/api/usuarios)" 403
chk "CSRF: origem externa" "$(code -b $A -X POST -H "$J" -H 'Origin: https://evil.example' -d '{}' $B/api/data)" 403
curl -s -b $A -c $A -X POST -H "$J" -d '{}' $B/api/logout >/dev/null
chk "logout encerra sessão" "$(code -b $A $B/api/me)" 401
echo "Resultado: $ok ok, $bad falhas"; rm -f $A $P; [ $bad -eq 0 ]
