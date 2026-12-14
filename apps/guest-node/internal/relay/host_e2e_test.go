package relay

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os/exec"
	"strings"
	"testing"
	"time"
)

func startHost(t *testing.T) *url.URL {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	t.Cleanup(cancel)
	cmd := exec.CommandContext(ctx, "node", "src/main.ts")
	cmd.Dir = "../../../host"
	cmd.Env = append(cmd.Environ(), "BITTEN_PORT=0", "BITTEN_DATA_DIR="+t.TempDir(), "BITTEN_FAKE=1",
		"BITTEN_GUEST_AUTHKEY=", "BITTEN_GUEST_NODE_BIN=", "BITTEN_MODEL_DIRS=", "BITTEN_OUTPUT_DIRS=")
	out, err := cmd.StdoutPipe()
	if err != nil {
		t.Fatal(err)
	}
	if err := cmd.Start(); err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() {
		cancel()
		_ = cmd.Wait()
	})
	const prefix = "bitten host "
	scanner := bufio.NewScanner(out)
	for scanner.Scan() {
		if addr, ok := strings.CutPrefix(scanner.Text(), prefix); ok {
			host, err := url.Parse(addr)
			if err != nil {
				t.Fatal(err)
			}
			return host
		}
	}
	t.Fatalf("격리 host 시작 실패: %v", scanner.Err())
	return nil
}

func request(t *testing.T, client *http.Client, method, address, body string, want int, cookie *http.Cookie) *http.Response {
	t.Helper()
	req, err := http.NewRequestWithContext(t.Context(), method, address, bytes.NewBufferString(body))
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/json")
	if cookie != nil {
		req.AddCookie(cookie)
	}
	res, err := client.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = res.Body.Close() })
	if res.StatusCode != want {
		t.Fatalf("%s %s: 응답 %d, 기대 %d", method, req.URL.Path, res.StatusCode, want)
	}
	return res
}

func TestShare002GuestHostE2E(t *testing.T) {
	host := startHost(t)
	guest := httptest.NewTLSServer(Handler(host))
	t.Cleanup(guest.Close)
	// 로컬 TLS 인증서도 검증한다. tailnet 발급 인증서는 OPS-003 smoke에서 확인한다.
	local := &http.Client{Timeout: 3 * time.Second}
	remote := guest.Client()
	remote.Timeout = local.Timeout
	request(t, local, "GET", host.String()+"/api/share", "", 200, nil)
	request(t, local, "PUT", host.String()+"/api/share/enabled", `{"enabled":true}`, 204, nil)
	var invite struct{ Code string }
	res := request(t, local, "POST", host.String()+"/api/share/invites", "", 200, nil)
	if err := json.NewDecoder(res.Body).Decode(&invite); err != nil {
		t.Fatal(err)
	}
	request(t, remote, "GET", guest.URL+"/api/settings", "", 403, nil)
	request(t, remote, "GET", guest.URL+"/api/share", "", 403, nil)
	request(t, remote, "GET", guest.URL+"/api/member/me", "", 401, nil)
	res = request(t, remote, "POST", guest.URL+"/api/share/memberships", `{"code":"`+invite.Code+`","name":"Guest"}`, 200, nil)
	cookies := res.Cookies()
	if len(cookies) != 1 || !cookies[0].Secure || !cookies[0].HttpOnly {
		t.Fatal("보안 참여자 쿠키 누락")
	}
	me := request(t, remote, "GET", guest.URL+"/api/member/me", "", 200, cookies[0])
	// MemberMeDto는 필드가 늘 수 있다(room 등): 이 경로가 확인할 것은 참여자 이름 하나.
	var who struct{ Name string }
	if err := json.NewDecoder(me.Body).Decode(&who); err != nil || who.Name != "Guest" {
		t.Fatal("참여자 이름 확인 실패")
	}
	request(t, remote, "GET", guest.URL+"/api/settings", "", 403, cookies[0])
}
