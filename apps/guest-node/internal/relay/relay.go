// Package relay는 게스트 tailnet에서 받은 요청을 이 PC의 host로 넘기는 얇은 중계다(SHARE-002 보호 모드).
// 참여자 경로만 넘기고, 주인 판정에 쓰이는 머리글은 지우고 늘 "중계됨" 표시를 붙인다.
// 세부 허용 목록과 판정은 host(SHARE-001 참여자 정책)가 정본이다. 여기서는 큰 문만 연다.
package relay

import (
	"net"
	"net/http"
	"net/http/httputil"
	"net/url"
	"strings"
)

// Allowed는 중계하는 경로 접두. 정본: packages/contracts `API.shareJoin`·`MEMBER_API_PREFIX`(교차 검사: relay-contract.test.ts).
var Allowed = []string{"/api/share/join", "/api/member/"}

// spoofable은 손님이 보내면 주인인 척할 수 있는 머리글. 받은 값은 모두 버린다.
var spoofable = []string{
	"Tailscale-User-Login", "Tailscale-User-Name", "Tailscale-User-Profile-Pic",
	"Tailscale-Funnel-Request", "X-Forwarded-For", "X-Forwarded-Host", "Forwarded",
}

func allowed(path string) bool {
	for _, p := range Allowed {
		if path == p || (strings.HasSuffix(p, "/") && strings.HasPrefix(path, p)) {
			return true
		}
	}
	return false
}

// Handler는 허용 경로만 upstream(host 루프백)으로 넘긴다. 그 밖은 upstream에 닿지 않고 403.
func Handler(upstream *url.URL) http.Handler {
	proxy := &httputil.ReverseProxy{
		Rewrite: func(r *httputil.ProxyRequest) {
			r.SetURL(upstream)
			for _, h := range spoofable {
				r.Out.Header.Del(h)
			}
			// host는 중계 머리글이 있으면 주인으로 보지 않는다(callerOf). 출발지는 한도 판정 키로 쓴다.
			host, _, err := net.SplitHostPort(r.In.RemoteAddr)
			if err != nil || host == "" {
				host = "guest"
			}
			r.Out.Header.Set("X-Forwarded-For", host)
		},
	}
	return http.HandlerFunc(func(w http.ResponseWriter, req *http.Request) {
		if !allowed(req.URL.Path) || strings.Contains(req.URL.Path, "..") {
			http.Error(w, "forbidden", http.StatusForbidden)
			return
		}
		proxy.ServeHTTP(w, req)
	})
}
