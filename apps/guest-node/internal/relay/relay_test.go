package relay

import (
	"net/http"
	"net/http/httptest"
	"net/url"
	"testing"
)

// fakeHost는 받은 요청을 기록하는 가짜 host.
func fakeHost(t *testing.T) (*url.URL, *[]*http.Request) {
	t.Helper()
	var got []*http.Request
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		got = append(got, r.Clone(r.Context()))
		w.WriteHeader(http.StatusOK)
	}))
	t.Cleanup(srv.Close)
	u, _ := url.Parse(srv.URL)
	return u, &got
}

func do(h http.Handler, method, path string, header http.Header) int {
	req := httptest.NewRequest(method, path, nil)
	req.RemoteAddr = "100.64.0.9:5555"
	for k, v := range header {
		req.Header[k] = v
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec.Code
}

func expectCode(t *testing.T, h http.Handler, want int, paths ...string) {
	t.Helper()
	for _, p := range paths {
		if c := do(h, http.MethodGet, p, nil); c != want {
			t.Errorf("%s: want %d, got %d", p, want, c)
		}
	}
}

func TestShare002GuestNode(t *testing.T) {
	t.Run("share_002_guest_node_only_serve", func(t *testing.T) {
		up, got := fakeHost(t)
		h := Handler(up)
		expectCode(t, h, http.StatusOK, "/api/share/join", "/api/member/me", "/api/member/runs")
		if len(*got) != 3 {
			t.Fatalf("허용 경로만 host에 닿는다, got %d", len(*got))
		}
	})

	t.Run("share_002_guest_node_keeps_personal", func(t *testing.T) {
		up, got := fakeHost(t)
		h := Handler(up)
		// 개인 데이터·주인 기능 경로는 host에 닿지 않는다.
		expectCode(t, h, http.StatusForbidden,
			"/", "/api/assets", "/api/vault/unlock", "/api/settings", "/api/share/invites",
			"/api/share/joinx", "/api/member/../assets", "/api/member/%2e%2e/assets")
		if len(*got) != 0 {
			t.Fatalf("막은 요청이 host에 닿음: %d", len(*got))
		}
		// 주인인 척하는 머리글은 지우고, 늘 중계 표시를 붙인다(host가 손님으로 판정).
		do(h, http.MethodGet, "/api/member/me", http.Header{
			"Tailscale-User-Login": {"owner@example.com"},
			"X-Forwarded-For":      {"127.0.0.1"},
		})
		r := (*got)[0]
		if v := r.Header.Get("Tailscale-User-Login"); v != "" {
			t.Errorf("주인 로그인 머리글이 남음: %q", v)
		}
		if v := r.Header.Get("X-Forwarded-For"); v != "100.64.0.9" {
			t.Errorf("중계 표시는 실제 출발지여야 함, got %q", v)
		}
	})
}
