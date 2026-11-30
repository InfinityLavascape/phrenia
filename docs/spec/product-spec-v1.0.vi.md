# PHRENIA
## Product & System Specification

**Phiên bản:** 1.0  
**Ngày:** 25/11/2026  
**Trạng thái:** Draft – Initial Development Specification  
**Loại tài liệu:** Product Requirements & System Design  
**Sản phẩm:** Phrenia – Time and Project Planning Application

---

# 1. Tổng quan sản phẩm

## 1.1. Giới thiệu

Phrenia là ứng dụng quản lý thời gian và tiến độ công việc, hướng đến học sinh, sinh viên và những nhóm dự án nhỏ. Sản phẩm cho phép người dùng xây dựng kế hoạch trên một trục thời gian dài, phân nhánh để thử nghiệm các phương án phân bổ thời gian khác nhau và hợp nhất những thay đổi khi đã lựa chọn được phương án phù hợp.

Khác với các ứng dụng quản lý lịch thông thường, Phrenia không tổ chức toàn bộ hoạt động thành những khối thời gian cố định trong ngày. Thay vào đó, hệ thống tập trung vào tiến trình của công việc, thời lượng dự kiến, deadline và mối quan hệ giữa các nhiệm vụ. Người dùng có thể lập kế hoạch ở cấp độ ngày, tuần hoặc tháng mà không cần xác định chính xác từng giờ làm việc.

Ý tưởng phân nhánh và hợp nhất kế hoạch được lấy cảm hứng từ Git. Một dự án có trục thời gian chính (Main Timeline), từ đó người dùng có thể tạo các nhánh (Branches) để thử nghiệm phương án khác. Những thay đổi được ghi nhận thông qua các commit. Khi một phương án được lựa chọn, người dùng có thể merge nhánh đó vào kế hoạch chính.

Phrenia đồng thời kết nối với các công cụ thực hiện công việc như Google Docs, Visual Studio Code và Canvas LMS. Những tích hợp này cho phép người dùng cập nhật trạng thái, hoàn thành subtask và ghi nhận hoạt động mà không phải thường xuyên chuyển sang ứng dụng Phrenia.

Một thành phần quan trọng khác là hệ thống Progress Evidence. Các phiên Pomodoro, ghi chú tiến độ và những hoạt động được người dùng xác nhận có thể trở thành minh chứng cho quá trình thực hiện nhiệm vụ. Phrenia sử dụng dữ liệu này để giúp người dùng so sánh kế hoạch với thực tế và điều chỉnh những dự định tiếp theo.

## 1.2. Tầm nhìn sản phẩm

Phrenia hướng đến trở thành một môi trường thống nhất để người dùng lập kế hoạch, thực hiện công việc, ghi nhận tiến độ và xây dựng lại kế hoạch dựa trên những gì thực sự đã xảy ra.

Giá trị cốt lõi của Phrenia không nằm ở việc cung cấp nhiều công cụ quản lý riêng biệt, mà ở việc kết nối chúng thành một vòng lặp liên tục:

**Planning → Execution → Evidence → Replanning.**

## 1.3. Vấn đề cần giải quyết

Người học và các nhóm dự án nhỏ thường sử dụng nhiều ứng dụng độc lập để quản lý cùng một công việc. Calendar cung cấp thông tin về thời gian, Kanban theo dõi trạng thái, Pomodoro hỗ trợ tập trung, LMS cung cấp bài tập và deadline, còn Google Docs hoặc VS Code là môi trường thực hiện công việc.

Những công cụ này thường không chia sẻ một mô hình tiến độ thống nhất. Người dùng phải tự chuyển thông tin giữa chúng, đồng thời tự đánh giá xem kế hoạch hiện tại có còn phù hợp với tình hình thực tế hay không.

Phrenia giải quyết vấn đề bằng cách sử dụng một trục thời gian thống nhất làm nền tảng cho việc lập kế hoạch, đồng thời kết nối trạng thái thực hiện và dữ liệu từ những công cụ bên ngoài.

## 1.4. Nguyên tắc thiết kế

Phrenia phải duy trì sáu nguyên tắc xuyên suốt quá trình phát triển.

**Timeline-first:** Trục thời gian là cấu trúc tổ chức chính của dự án. Kanban, Pomodoro và các tính năng khác phải liên kết với timeline thay vì trở thành những hệ thống độc lập.

**Branchable planning:** Người dùng có thể xây dựng nhiều phương án kế hoạch khác nhau mà không làm mất hoặc ghi đè kế hoạch ban đầu.

**Separation of planning and execution:** Kế hoạch dự kiến và hoạt động thực tế phải được lưu trữ riêng biệt. Thay đổi một branch không được làm mất lịch sử Pomodoro hoặc bằng chứng tiến độ.

**Evidence-based progress:** Tiến độ phải được thể hiện thông qua trạng thái công việc và các hoạt động được ghi nhận. Thời gian tập trung không được mặc định đồng nghĩa với tỷ lệ hoàn thành.

**Workflow integration:** Người dùng có thể cập nhật tiến độ từ các công cụ đang sử dụng mà không cần liên tục mở Phrenia.

**Human-controlled intelligence:** AI chỉ phân tích và đề xuất. Người dùng có quyền chấp nhận, chỉnh sửa hoặc từ chối mọi thay đổi quan trọng.

---

# 2. Đối tượng người dùng và phạm vi sản phẩm

## 2.1. Đối tượng người dùng

Đối tượng chính của Phrenia gồm học sinh, sinh viên làm việc độc lập và các nhóm học tập hoặc nhóm dự án nhỏ.

Người dùng cá nhân thường phải quản lý nhiều bài tập, bài nghiên cứu, hoạt động tự học và dự án có deadline khác nhau. Một số công việc có thời hạn cố định, trong khi những công việc khác có thể được thực hiện linh hoạt. Họ cần một hệ thống giúp phân bổ thời gian và điều chỉnh kế hoạch khi phát sinh nhiệm vụ mới.

Nhóm học tập và nhóm dự án thường có từ ba đến năm thành viên. Các thành viên cần thống nhất kế hoạch, phân chia công việc, cập nhật trạng thái và biết được tiến độ chung. Phrenia cần hỗ trợ cộng tác ở mức vừa đủ mà không yêu cầu nhóm tuân thủ một quy trình quản lý phức tạp.

Nhân viên văn phòng làm việc độc lập là đối tượng mở rộng. Những nhu cầu như quản lý công việc cá nhân, theo dõi deadline và phân bổ thời gian có thể được đáp ứng bằng nền tảng hiện tại, nhưng các workflow chuyên biệt cho doanh nghiệp chưa thuộc phạm vi MVP.

## 2.2. Quy mô và giả định

MVP được xây dựng cho một nhóm người dùng nhỏ, phục vụ dự án cá nhân và đồ án môn học. Một workspace có thể thuộc về một cá nhân hoặc một nhóm. Một workspace có thể chứa nhiều project, và mỗi project có một timeline riêng.

MVP dự kiến hỗ trợ tốt các nhóm từ ba đến năm người. Hệ thống chưa cần tối ưu cho hàng nghìn người dùng đồng thời, nhiều cấp tổ chức hoặc quy trình phê duyệt doanh nghiệp.

## 2.3. Phạm vi MVP

Phiên bản đầu tiên phải có hệ thống tài khoản, workspace, project, timeline, branch, commit và merge. Đây là nền tảng bắt buộc vì chúng định nghĩa sự khác biệt chính của Phrenia.

MVP cũng phải có task, subtask, Kanban, Pomodoro, Progress Evidence và cộng tác nhóm cơ bản. Những thành phần này cho phép người dùng thực sự sử dụng Phrenia từ lúc lập kế hoạch đến khi hoàn thành công việc.

Các tích hợp Google Docs, VS Code và Canvas phải kết nối với tài khoản hoặc môi trường thật, không chỉ sử dụng dữ liệu giả lập. Google Calendar là tính năng tùy chọn, nhưng nếu được đưa vào MVP thì phải sử dụng dữ liệu thật và có cơ chế cấp quyền phù hợp.

AI được triển khai ở mức hỗ trợ ước lượng, ưu tiên, giải thích xung đột và đề xuất phương án kế hoạch. AI không tự động thay đổi main timeline.

## 2.4. Những tính năng ngoài phạm vi MVP

Phrenia chưa cần xây dựng ứng dụng mobile riêng, hệ thống thanh toán, mạng xã hội, marketplace, kho lưu trữ tài liệu, hệ thống quản trị doanh nghiệp, phân tích hiệu suất nhân viên hoặc cơ chế tự động tối ưu lịch toàn diện.

Việc đồng bộ hai chiều giữa tất cả dịch vụ bên ngoài cũng không thuộc MVP. Phrenia chủ yếu đọc dữ liệu từ những dịch vụ cung cấp nguồn thông tin chính thức và gửi lại những cập nhật tiến độ mà người dùng chủ động thực hiện.

---

# 3. Mô hình thời gian và Branchable Timeline

## 3.1. Khái niệm Timeline

Mỗi project có một Timeline đại diện cho tiến trình kế hoạch của project đó. Timeline sử dụng một trục thời gian liên tục, có thể được thu phóng theo ngày, tuần, tháng hoặc khoảng thời gian dài hơn.

Timeline không phải một bảng lịch được chia thành các ô cố định trong ngày. Nó không yêu cầu mọi nhiệm vụ đều phải có giờ bắt đầu và giờ kết thúc chính xác.

Một task có thể có ngày bắt đầu dự kiến, ngày kết thúc dự kiến, thời lượng ước tính hoặc chỉ có deadline. Những thông tin này được sử dụng để thể hiện vị trí và phạm vi công việc trên timeline.

Hệ thống phải phân biệt rõ ba giá trị: deadline, planned duration và planned time window. Deadline là thời điểm cần hoàn thành công việc. Planned duration là số giờ dự kiến thực sự dành cho công việc. Planned time window là khoảng thời gian mà người dùng dự định phân bổ cho nhiệm vụ.

Ví dụ, một bài nghiên cứu có deadline ngày 20/12, planned duration là 8 giờ và planned time window từ ngày 01/12 đến ngày 15/12. Ba giá trị trên không được coi là một.

## 3.2. Main Timeline

Main Timeline là phương án kế hoạch chuẩn của project. Khi người dùng tạo project, hệ thống khởi tạo main branch mặc định.

Main Timeline thể hiện các task đã được đưa vào kế hoạch, các milestone, deadline và những khoảng thời gian dự kiến. Nó không nhất thiết phải chứa toàn bộ task trong project. Những task chưa được lên kế hoạch vẫn có thể nằm trong backlog.

Người dùng có thể thêm, chỉnh sửa, di chuyển hoặc xóa task khỏi kế hoạch. Những thay đổi quan trọng được ghi nhận bằng commit để có thể truy xuất và so sánh sau này.

Main branch là nhánh được sử dụng làm cơ sở cho kế hoạch hiện hành. Các branch khác không tự động thay đổi main branch.

## 3.3. Branch

Branch là một phương án kế hoạch thay thế được tạo từ một trạng thái cụ thể của Timeline.

Người dùng có thể tạo branch để thử nghiệm phương án ưu tiên khác, thay đổi thời gian thực hiện, phân chia lại nhiệm vụ hoặc xử lý khi deadline bị điều chỉnh.

Mỗi branch phải có định danh duy nhất, tên, mô tả tùy chọn, người tạo, thời điểm tạo, base commit và head commit hiện tại.

Người dùng được phép đổi tên branch. Tên mặc định có thể được tạo từ mục đích hoặc thời điểm tạo, nhưng không bắt buộc sử dụng quy ước đặt tên như Git.

Một branch có thể được tạo từ head commit hiện tại của main branch hoặc từ một commit cũ. Khi tạo branch, hệ thống giữ nguyên trạng thái kế hoạch tại commit được chọn để branch có một điểm xuất phát xác định.

Branch không phải bản sao độc lập hoàn toàn của dữ liệu thực tế. Nó chỉ chứa một phương án kế hoạch. Lịch sử thực hiện công việc, phiên Pomodoro và evidence vẫn được quản lý ở cấp độ project.

Trong MVP, người dùng có thể tạo nhiều branch từ cùng một main branch. Branch có thể được tiếp tục chỉnh sửa sau khi một branch khác được merge, nhưng mọi khác biệt phát sinh phải được xử lý bằng cơ chế merge.

## 3.4. Commit

Commit là bản ghi bất biến về một thay đổi có ý nghĩa trong kế hoạch.

Một commit có thể ghi nhận việc tạo task, thay đổi thời lượng, điều chỉnh deadline, thay đổi assignee, thêm dependency hoặc thay đổi vị trí của task trên timeline.

Mỗi commit phải có ID, branch liên quan, parent commit, người tạo, thời điểm tạo, thông điệp mô tả và danh sách thay đổi.

Commit thông thường có một parent commit. Merge commit có hai parent commit, đại diện cho lịch sử của branch nguồn và branch đích.

Không phải mọi thao tác giao diện đều cần tạo commit ngay lập tức. Phrenia có thể gom những thay đổi liên tiếp thành một lần lưu có ý nghĩa, chẳng hạn sau khi người dùng hoàn thành chỉnh sửa hoặc xác nhận một nhóm thao tác.

Commit không được chỉnh sửa sau khi tạo. Nếu muốn thay đổi nội dung kế hoạch đã commit, người dùng phải tạo commit mới.

## 3.5. Merge

Merge đưa những thay đổi từ một branch vào một branch đích.

MVP sử dụng cơ chế three-way merge, so sánh trạng thái tại base commit với trạng thái hiện tại của branch nguồn và branch đích.

Nếu hai branch sửa những trường khác nhau của cùng một task, hệ thống có thể kết hợp các thay đổi đó tự động. Nếu cả hai branch cùng thay đổi một trường, hệ thống phải đánh dấu xung đột và yêu cầu người dùng lựa chọn.

Ví dụ, branch A thay đổi deadline của task từ ngày 12/12 sang 15/12, trong khi main branch thay đổi deadline từ ngày 12/12 sang 14/12. Khi merge, Phrenia không được tự chọn một ngày. Người dùng phải chọn một trong hai giá trị hoặc nhập giá trị mới.

Hệ thống cũng phải xử lý xung đột do xóa và chỉnh sửa. Nếu một branch xóa task trong khi branch còn lại thay đổi nội dung task đó, người dùng phải quyết định giữ task, xóa task hoặc đưa ra phương án khác.

Sau khi merge thành công, hệ thống tạo merge commit trên branch đích và lưu lại hai parent commit. Branch nguồn được đánh dấu là đã merge nhưng không bị xóa.

MVP không yêu cầu rebase hoặc cherry-pick phức tạp. Người dùng có thể tạo branch mới từ main branch hiện tại nếu muốn bắt đầu một phương án khác.

## 3.6. Scheduling conflict và Merge conflict

Phrenia phải phân biệt hai loại xung đột.

Scheduling conflict xảy ra khi hai nhiệm vụ được lập kế hoạch trùng thời gian và cùng yêu cầu một tài nguyên hoặc một người thực hiện. Đây là cảnh báo về khả năng kế hoạch không khả thi, không phải lỗi dữ liệu.

Merge conflict xảy ra khi các branch sửa đổi cùng một dữ liệu kế hoạch theo những cách không thể tự động kết hợp.

Scheduling conflict được phát hiện bằng quy tắc kiểm tra khoảng thời gian và người phụ trách. Merge conflict được phát hiện bằng cách so sánh lịch sử thay đổi.

Hai nhiệm vụ của hai thành viên khác nhau có thể diễn ra đồng thời mà không tạo xung đột. Một task có thể được thực hiện song song nếu người dùng xác định rằng nó không yêu cầu cùng một nguồn lực độc quyền.

MVP không được tự động xóa hoặc di chuyển task khi phát hiện scheduling conflict. Hệ thống chỉ cảnh báo, giải thích nguyên nhân và đưa ra lựa chọn điều chỉnh.

## 3.7. Giao diện Timeline

Giao diện Timeline sử dụng trục ngang để biểu diễn thời gian. Main branch được hiển thị ở vị trí nổi bật. Mỗi branch có một lane riêng, căn chỉnh với cùng một trục thời gian để người dùng có thể so sánh.

Task được biểu diễn bằng đoạn hoặc nhãn trên timeline. Deadline được biểu diễn bằng marker riêng. Milestone được thể hiện bằng điểm đánh dấu. Commit có thể được hiển thị tại những vị trí phát sinh thay đổi.

Khi người dùng chọn một branch, giao diện chuyển sang hiển thị trạng thái kế hoạch tương ứng. Hệ thống không chồng toàn bộ task của mọi branch lên cùng một lane vì điều đó sẽ khiến giao diện khó đọc.

Người dùng có thể thu phóng, kéo trục thời gian, chọn khoảng thời gian cần xem và mở chi tiết task. Giao diện phải có cách phân biệt rõ task đang nằm trong backlog với task đã được lên kế hoạch.

Trong MVP, ưu tiên giao diện Branch Lanes vì dễ hiểu đối với học sinh và người dùng không quen Git. Mô hình commit graph vẫn được lưu trong backend để phục vụ lịch sử và merge.

---

# 4. Mô hình dữ liệu

## 4.1. Nguyên tắc dữ liệu

Mô hình dữ liệu Phrenia phải phân biệt giữa dữ liệu định danh, dữ liệu kế hoạch, dữ liệu thực thi và dữ liệu tích hợp.

Dữ liệu định danh gồm workspace, project, thành viên và task ID. Dữ liệu kế hoạch chứa thông tin thay đổi theo branch. Dữ liệu thực thi chứa trạng thái thực tế, Pomodoro và evidence. Dữ liệu tích hợp lưu thông tin kết nối và các đối tượng được đồng bộ từ dịch vụ bên ngoài.

Việc phân chia này đảm bảo người dùng có thể quay lại một branch cũ mà không làm mất những hoạt động đã xảy ra.

## 4.2. Workspace và Project

Workspace là không gian làm việc của cá nhân hoặc nhóm. Mỗi workspace có một owner và có thể có nhiều thành viên.

Project là đơn vị quản lý công việc chính. Mỗi project thuộc một workspace và có một Timeline riêng.

Một project có tên, mô tả, trạng thái, thời điểm tạo, người tạo và danh sách thành viên. Project có thể được lưu trữ khi hoàn thành nhưng không nên bị xóa chỉ vì người dùng không còn làm việc trên đó.

## 4.3. Branch và Commit

Branch lưu thông tin về phương án kế hoạch, gồm ID, tên, trạng thái, base commit, head commit, người tạo và thời điểm tạo.

Commit lưu thông tin về thay đổi kế hoạch. Dữ liệu commit phải bất biến và cho phép truy xuất parent commit.

Một commit có thể chứa nhiều thay đổi. Ví dụ, một commit có thể thay đổi deadline của task A, thêm task B và thay đổi thời lượng của task C.

Backend có thể lưu changeset dưới dạng các thao tác thay đổi hoặc snapshot có phiên bản. Tuy nhiên, mô hình logic phải đảm bảo khả năng tái dựng trạng thái kế hoạch tại bất kỳ commit nào.

## 4.4. Task và Subtask

Task là một công việc thuộc project và có ID ổn định xuyên suốt các branch.

Task gồm tiêu đề, mô tả, nguồn tạo, thời điểm tạo và thông tin nhận dạng. Các trường thuộc kế hoạch như deadline, planned time window, estimate, priority, assignee, dependency và branch inclusion được lưu theo phiên bản kế hoạch.

Subtask là một phần nhỏ của task. Subtask có ID ổn định, tiêu đề, mô tả, người phụ trách tùy chọn, estimate và trạng thái thực hiện.

Những thay đổi về cấu trúc kế hoạch của subtask phải được ghi nhận trong lịch sử phiên bản. Trạng thái thực tế của subtask được quản lý ở lớp execution để không bị hoàn tác khi người dùng quay lại branch cũ.

## 4.5. Execution State

Execution State lưu trạng thái thực tế của task và subtask. Các trạng thái chính gồm Backlog, Planned, In Progress, Review và Done.

Trạng thái thực tế không phụ thuộc vào branch. Nếu một task đã hoàn thành, việc chuyển sang branch cũ không được khiến nó tự động trở lại trạng thái chưa hoàn thành.

Nếu một task đã hoàn thành nhưng không xuất hiện trong phương án hiện tại, giao diện phải thể hiện rằng task đã hoàn thành nhưng không nằm trong kế hoạch của branch đang xem.

## 4.6. PomodoroSession

PomodoroSession đại diện cho một phiên tập trung gắn với một task và có thể gắn với một subtask.

Dữ liệu bao gồm ID, user ID, task ID, subtask ID tùy chọn, planned duration, actual duration, thời điểm bắt đầu, thời điểm kết thúc, trạng thái và ghi chú.

Một phiên có thể ở trạng thái Completed, Interrupted hoặc Cancelled. Người dùng có thể tạm dừng hoặc tiếp tục phiên, nhưng các khoảng thời gian tạm dừng không được tính vào actual focus duration.

MVP mặc định sử dụng phiên 25 phút và thời gian nghỉ 5 phút. Người dùng có thể tùy chỉnh thời lượng. Mỗi phiên chỉ gắn với một task để tránh việc phân bổ thời gian không rõ ràng.

Một người dùng không thể có nhiều phiên Pomodoro đang chạy đồng thời trên các thiết bị khác nhau. Backend phải kiểm tra và xử lý trường hợp này.

## 4.7. Progress Evidence

Evidence là một bản ghi minh chứng cho hoạt động hoặc kết quả liên quan đến task.

Các loại evidence trong MVP gồm Pomodoro session, subtask completion, progress note, liên kết tài liệu và Git commit metadata.

Evidence có ID, loại, task ID, người tạo, thời điểm, nguồn và nội dung mô tả tùy chọn.

Evidence không phải một khẳng định tự động rằng công việc đã hoàn thành. Một phiên Pomodoro chứng minh một phiên tập trung đã được ghi nhận, không chứng minh chất lượng hoặc kết quả cuối cùng của công việc.

## 4.8. Integration và External Object

Integration đại diện cho một kết nối với dịch vụ bên ngoài. Nó lưu provider, chủ tài khoản, trạng thái kết nối, quyền đã cấp, thời điểm đồng bộ cuối và thông tin token được mã hóa.

External Object đại diện cho một đối tượng nhập từ hệ thống bên ngoài, chẳng hạn Canvas Assignment hoặc Google Calendar busy interval.

Mỗi External Object phải có định danh bên ngoài và khóa liên kết với integration. Điều này giúp tránh tạo task trùng lặp khi đồng bộ nhiều lần.

## 4.9. Sprint

Sprint là một khoảng thời gian thực hiện công việc của nhóm hoặc cá nhân. Sprint có tên, mục tiêu, ngày bắt đầu, ngày kết thúc, danh sách task và trạng thái.

Sprint là một đối tượng riêng, không phải branch. Một branch có thể chứa nhiều sprint và một sprint có thể được lập kế hoạch lại khi branch thay đổi.

## 4.10. Quan hệ dữ liệu

Mô hình logic tổng quát:

- Một Workspace chứa nhiều Project và nhiều Member.
- Một Project có một Timeline, một main branch và nhiều branch.
- Một Branch có nhiều Commit.
- Một Commit chứa nhiều thay đổi kế hoạch.
- Một Project có nhiều Task.
- Một Task có nhiều Subtask, PomodoroSession và Evidence.
- Một Project có nhiều Sprint.
- Một Workspace hoặc Project có nhiều Integration theo quyền truy cập.
- Một Integration có nhiều External Object và Sync Record.

Mô hình trên là mô hình logic. Đội backend được phép lựa chọn cách lưu trữ cụ thể miễn là bảo toàn lịch sử và các quy tắc nhất quán dữ liệu.

---

# 5. Quản lý công việc và Kanban

## 5.1. Mục đích

Kanban là giao diện quản lý trạng thái công việc, trong khi Timeline quản lý phương án phân bổ thời gian.

Hai giao diện phải sử dụng cùng một nguồn dữ liệu task. Thay đổi trên Kanban phải được phản ánh trong trạng thái thực tế và thay đổi vị trí kế hoạch trên Timeline phải được phản ánh trong branch đang được xem.

## 5.2. Trạng thái công việc

MVP sử dụng năm trạng thái mặc định: Backlog, Planned, In Progress, Review và Done.

Backlog đại diện cho những công việc chưa được lên kế hoạch. Planned đại diện cho công việc đã được phân bổ trên timeline nhưng chưa bắt đầu. In Progress đại diện cho công việc đang được thực hiện. Review đại diện cho công việc chờ kiểm tra hoặc phản hồi. Done đại diện cho công việc đã hoàn thành.

Trạng thái có thể được thay đổi bằng thao tác kéo thả. Người dùng cũng có thể thay đổi trạng thái từ task detail, Google Docs add-on hoặc VS Code extension.

Trạng thái là dữ liệu thực tế ở cấp project, không phải dữ liệu riêng của từng branch. Branch chỉ xác định công việc có nằm trong phương án kế hoạch đang xem hay không.

## 5.3. Tạo và di chuyển task

Người dùng có thể tạo task từ Kanban, Timeline hoặc từ dữ liệu nhập vào. Task mới có thể được đưa vào backlog mà chưa cần deadline hoặc planned duration.

Khi người dùng kéo task lên một lane của Timeline, task được đưa vào kế hoạch của branch đang chọn. Khi người dùng di chuyển task từ một cột Kanban sang cột khác, trạng thái thực tế thay đổi nhưng deadline và thời lượng dự kiến không tự động thay đổi.

MVP không tự động điều chỉnh deadline khi task được chuyển sang In Progress hoặc Done. Những thay đổi liên quan đến thời gian phải được người dùng xác nhận.

## 5.4. Subtask

Subtask giúp chia nhỏ một công việc thành những phần có thể thực hiện và kiểm tra được.

Mỗi task có thể có nhiều subtask. Subtask có trạng thái riêng, thời lượng ước tính tùy chọn và người phụ trách tùy chọn.

MVP tính tỷ lệ hoàn thành subtask theo số lượng:

Progress = Completed Subtasks / Total Subtasks × 100%.

Nếu task không có subtask, hệ thống không tự tạo tỷ lệ phần trăm giả. Người dùng có thể đánh dấu task hoàn thành trực tiếp.

Thời gian Pomodoro không được dùng để tự động tăng tỷ lệ hoàn thành. Một task có thể có nhiều giờ tập trung nhưng vẫn chưa hoàn thành.

## 5.5. Dependency

MVP hỗ trợ dependency đơn giản ở cấp task. Một task có thể được đánh dấu là phụ thuộc vào task khác.

Khi task tiền nhiệm chưa hoàn thành, Phrenia có thể cảnh báo nếu người dùng cố gắng bắt đầu hoặc lên kế hoạch cho task phụ thuộc.

Hệ thống chưa cần hỗ trợ dependency phức tạp như critical path hoặc tự động tính toán toàn bộ lịch dự án.

---

# 6. Pomodoro và Progress Evidence

## 6.1. Pomodoro Timer

Pomodoro Timer cho phép người dùng bắt đầu một phiên tập trung từ task hoặc subtask đang thực hiện.

Khi bắt đầu phiên, hệ thống lưu thời điểm bắt đầu và thời lượng dự kiến. Khi kết thúc, người dùng xác nhận kết quả, có thể nhập ghi chú và hệ thống lưu lại thời lượng thực tế.

Người dùng có thể tạm dừng, tiếp tục, hủy hoặc kết thúc sớm một phiên. Phiên bị gián đoạn không được tự động ghi nhận là hoàn thành.

Nếu ứng dụng bị đóng hoặc thiết bị mất kết nối, backend vẫn phải giữ được thông tin về phiên đã bắt đầu. Khi người dùng mở lại ứng dụng, hệ thống hiển thị trạng thái phiên và yêu cầu xác nhận nếu thời điểm kết thúc không rõ ràng.

## 6.2. Progress Evidence

Mỗi phiên Pomodoro hoàn thành có thể được chuyển thành một evidence gắn với task tương ứng.

Người dùng có thể thêm ghi chú như nội dung đã thực hiện, kết quả đạt được hoặc vấn đề gặp phải.

Ngoài Pomodoro, người dùng có thể tạo evidence thủ công, hoàn thành subtask, liên kết Google Docs hoặc đính kèm metadata Git commit.

Hệ thống phải phân biệt evidence do Phrenia tạo ra, evidence được ghi nhận từ tích hợp và evidence do người dùng nhập.

Không được tự động đánh giá task là Done chỉ vì có một số lượng Pomodoro nhất định.

## 6.3. Phạm vi MVP

MVP có timer tùy chỉnh, mặc định 25 phút tập trung và 5 phút nghỉ. Một phiên chỉ gắn với một task. Người dùng có thể thêm note cuối phiên và xem lịch sử các phiên trước đó.

Những tính năng như phân tích mức độ tập trung, gợi ý giờ làm việc tối ưu, thống kê thói quen hoặc tự động phát hiện nội dung công việc chưa thuộc MVP.

---

# 7. Cộng tác nhóm

## 7.1. Workspace và thành viên

Owner có quyền quản lý workspace, mời hoặc xóa thành viên, tạo project và cấp quyền truy cập.

Editor có thể tạo và chỉnh sửa task, subtask, timeline, branch và evidence trong project được cấp quyền.

Viewer có thể xem thông tin nhưng không được chỉnh sửa.

MVP chưa cần hệ thống vai trò tùy chỉnh. Quyền truy cập tối thiểu gồm Owner, Editor và Viewer.

## 7.2. Phân công công việc

Một task có một người phụ trách chính và có thể có thêm thành viên tham gia.

Khi task được phân công, người phụ trách có thể cập nhật trạng thái, ghi nhận Pomodoro và thêm evidence theo quyền được cấp.

## 7.3. Đồng bộ thay đổi

Các thay đổi của thành viên phải được lưu thông qua backend API. Khi hai người cùng chỉnh sửa một task, hệ thống kiểm tra phiên bản dữ liệu trước khi ghi.

Nếu dữ liệu đã bị thay đổi kể từ lần tải gần nhất, người dùng phải được thông báo và có cơ hội tải lại hoặc giải quyết thay đổi.

MVP không yêu cầu chỉnh sửa đồng thời theo kiểu Google Docs. Cộng tác được thực hiện thông qua cập nhật dữ liệu có kiểm soát, polling hoặc thông báo realtime ở những vị trí cần thiết.

## 7.4. Branch trong nhóm

Thành viên có quyền Editor có thể tạo branch riêng để đề xuất một phương án khác.

Branch phải thể hiện người tạo và các thay đổi đã thực hiện. Những thay đổi trên branch không làm ảnh hưởng main branch cho đến khi được merge.

MVP không bắt buộc mọi thành viên phải phê duyệt merge, nhưng hệ thống phải lưu người thực hiện merge và có thể hiển thị lịch sử thay đổi cho những thành viên được quyền truy cập.

---

# 8. Tích hợp với các dịch vụ bên ngoài

## 8.1. Nguyên tắc chung

Phrenia không thay thế Google Docs, VS Code, Google Calendar hoặc Canvas. Những dịch vụ này tiếp tục là môi trường làm việc hoặc nguồn thông tin chính thức.

Tất cả tích hợp phải kết nối với backend thông qua API được xác thực. Client không được truy cập trực tiếp database hoặc lưu token nhạy cảm dưới dạng có thể đọc được.

Mỗi integration phải có trạng thái Connected, Disconnected, Needs Reauthorization hoặc Error. Người dùng có quyền thu hồi kết nối.

Việc đồng bộ phải có cơ chế chống trùng lặp, lưu thời điểm đồng bộ cuối, xử lý lỗi và cho phép đồng bộ lại.

## 8.2. Google Docs Add-on

Google Docs Add-on được xây dựng bằng Google Apps Script. Nó cung cấp một sidebar hoặc menu ngay trong giao diện Google Docs để người dùng truy cập các chức năng của Phrenia.

Khi tài liệu đang mở, add-on cho phép người dùng liên kết tài liệu với một task trong Phrenia. Sau khi liên kết, sidebar có thể hiển thị tiêu đề task, trạng thái, deadline, subtask và ghi chú tiến độ.

Người dùng có thể cập nhật trạng thái, hoàn thành subtask, thêm progress note hoặc mở project tương ứng trong Phrenia.

Việc xác thực sử dụng tài khoản Google thật của người dùng kết hợp với tài khoản Phrenia. Add-on phải yêu cầu quyền truy cập Google theo đúng phạm vi cần thiết. Nếu chỉ cần nhận diện tài liệu đang mở, không nên xin quyền đọc toàn bộ Google Drive.

MVP không tự động theo dõi từng lần gõ phím, không đọc nội dung toàn bộ tài liệu liên tục và không tự đánh giá chất lượng bài viết. Việc sử dụng nội dung tài liệu làm đầu vào AI phải là hành động riêng, có sự đồng ý của người dùng.

Kết nối với backend Phrenia sử dụng token xác thực riêng cho add-on. Token phải có thời hạn và có thể thu hồi.

**Yêu cầu nghiệm thu:** Người dùng đăng nhập bằng tài khoản Google thật, liên kết được tài liệu Docs thật với task thật, cập nhật trạng thái hoặc subtask trong sidebar và nhìn thấy thay đổi trên Phrenia Web.

Tài liệu kỹ thuật: https://developers.google.com/workspace/add-ons/editors/docs

## 8.3. Visual Studio Code Extension

VS Code Extension cho phép người dùng cập nhật tiến độ lập trình ngay trong môi trường phát triển.

Extension cung cấp một sidebar hoặc view container để hiển thị project, task hiện hành, trạng thái và subtask.

Người dùng có thể đăng nhập Phrenia, liên kết workspace VS Code với project, chọn task, bắt đầu Pomodoro, cập nhật subtask, thêm progress note và ghi nhận Git commit metadata.

Nếu workspace có Git repository, extension có thể lấy commit hash, message và thời điểm commit. Người dùng phải chủ động xác nhận việc liên kết commit với task. Extension không được tự động đọc source code hoặc gửi toàn bộ repository đến backend.

Giao diện nên ưu tiên Tree View, Status Bar và Commands của VS Code. Webview chỉ được sử dụng khi các thành phần giao diện sẵn có không đáp ứng được yêu cầu.

Extension phải sử dụng cơ chế xác thực phù hợp với VS Code và backend Phrenia. Thông tin xác thực không được lưu trong file cấu hình workspace hoặc repository.

**Yêu cầu nghiệm thu:** Extension được cài đặt trong VS Code thật, đăng nhập được tài khoản Phrenia, tải danh sách task, cập nhật trạng thái, ghi nhận Pomodoro và liên kết metadata của một Git commit với task.

Tài liệu kỹ thuật: https://code.visualstudio.com/api/

## 8.4. Google Calendar

Google Calendar là tích hợp tùy chọn nhằm cung cấp thông tin về thời gian bận của người dùng.

Phrenia không dùng Google Calendar làm nơi quản lý task. Thay vào đó, hệ thống sử dụng những khoảng thời gian bận để phát hiện kế hoạch có thể xung đột với lịch hiện tại.

MVP sử dụng chế độ read-only và ưu tiên API FreeBusy. Cách này cho phép lấy khoảng thời gian bận mà không cần nhập toàn bộ tiêu đề hoặc nội dung sự kiện vào Phrenia.

Người dùng có thể chọn calendar cần kiểm tra và cấp quyền truy cập phù hợp. Phrenia chỉ sử dụng các khoảng bận cần thiết để phân tích kế hoạch.

MVP không tự động tạo, sửa hoặc xóa sự kiện Google Calendar. Phrenia cũng không tự động biến task thành Calendar event.

Nếu về sau cần đọc chi tiết sự kiện, hệ thống phải yêu cầu quyền bổ sung và nêu rõ mục đích.

**Yêu cầu nghiệm thu:** Người dùng kết nối được Google Calendar thật, chọn calendar cần sử dụng, đồng bộ được thông tin bận và nhìn thấy cảnh báo khi kế hoạch trùng với khoảng thời gian đó.

Tài liệu kỹ thuật: https://developers.google.com/workspace/calendar/api/v3/reference/freebusy/query

## 8.5. Canvas Instructure LMS

Canvas LMS là nguồn dữ liệu chính thức cho bài tập và quiz của người dùng khi trường học cung cấp quyền truy cập API.

Mục tiêu của tích hợp là nhập các nhiệm vụ học tập vào Phrenia, bao gồm thông tin khóa học, tên bài tập, mô tả, deadline và các metadata cần thiết.

Các API cần thiết gồm danh sách courses, assignments và quizzes. Phrenia có thể sử dụng points possible và assignment group information nếu dữ liệu được API trả về.

Không được mặc định points possible là tỷ trọng điểm cuối cùng của toàn môn học. Nếu muốn sử dụng trọng số điểm để hỗ trợ AI ưu tiên, hệ thống phải phân biệt dữ liệu điểm tối đa với trọng số thực sự của assignment group.

Phương thức kết nối ưu tiên là OAuth 2.0 thông qua Developer Key được cấp hoặc phê duyệt cho ứng dụng Phrenia. Đối với môi trường thử nghiệm cá nhân hoặc pilot, personal access token có thể được hỗ trợ như một phương án riêng nếu chính sách instance cho phép.

Token phải được mã hóa khi lưu trữ, chỉ sử dụng qua backend và có khả năng thu hồi. Canvas OAuth có cơ chế access token và refresh token; hệ thống phải xử lý thời hạn token và quá trình cấp lại quyền.

Mỗi assignment hoặc quiz được nhập phải có external ID và integration ID để ngăn việc tạo trùng task. Người dùng có thể chọn khóa học muốn đồng bộ.

Khi Canvas thay đổi deadline hoặc nội dung bài tập, Phrenia cập nhật dữ liệu nguồn nhưng không được âm thầm ghi đè giá trị do người dùng tự điều chỉnh. Nếu hai giá trị khác nhau, hệ thống hiển thị thông báo thay đổi và cho phép người dùng xác nhận.

Khi một assignment bị xóa hoặc không còn khả dụng trên Canvas, task tương ứng trong Phrenia được đánh dấu là nguồn bên ngoài không còn hoạt động. Task không bị xóa tự động vì có thể đã chứa evidence hoặc ghi chú.

MVP không sửa assignment, quiz, deadline hoặc điểm số trên Canvas. Không đồng bộ nội dung bài làm, đáp án quiz hoặc dữ liệu nhạy cảm không cần thiết.

Việc kết nối thực tế phụ thuộc vào cấu hình của Canvas instance, quyền của người dùng, Developer Key và chính sách quản trị của trường. Vì vậy, kiểm chứng kết nối với ít nhất một Canvas instance thật là điều kiện bắt buộc trước khi cam kết tích hợp có thể hoạt động với mọi trường.

**Yêu cầu nghiệm thu:** Người dùng kết nối được với Canvas instance thật, lấy được danh sách khóa học và bài tập/quiz, nhập dữ liệu thành task, đồng bộ lại mà không tạo trùng và nhận biết được thay đổi từ nguồn.

Tài liệu kỹ thuật:
- https://canvas.instructure.com/doc/api/assignments.html
- https://canvas.instructure.com/doc/api/quizzes.html
- https://canvas.instructure.com/doc/api/file.oauth.html
- https://canvas.instructure.com/doc/api/file.pagination.html

## 8.6. Đồng bộ và xử lý lỗi tích hợp

Đồng bộ dữ liệu phải được thực hiện thông qua background jobs. Các tác vụ này không được làm chậm thao tác chính của người dùng.

Mỗi lần đồng bộ lưu thời điểm thực hiện, trạng thái, số đối tượng thành công, số đối tượng lỗi và thông tin cần thiết để thử lại.

Phrenia phải hỗ trợ pagination khi API trả về nhiều dữ liệu. Hệ thống phải xử lý lỗi xác thực, token hết hạn, lỗi mạng và rate limit. Khi gặp lỗi 429 từ Canvas hoặc lỗi giới hạn tương tự từ dịch vụ khác, hệ thống phải áp dụng retry có backoff thay vì gửi request liên tục.

Nếu một lần đồng bộ thất bại giữa chừng, dữ liệu đã đồng bộ thành công không được nhân đôi khi thực hiện lại.

---

# 9. AI-Assisted Planning

## 9.1. Mục tiêu

AI trong Phrenia hỗ trợ người dùng đưa ra quyết định lập kế hoạch tốt hơn. AI không thay thế Timeline, không tự quản lý toàn bộ project và không có quyền tự thực hiện những thay đổi quan trọng.

Các đề xuất của AI phải được hiển thị dưới dạng nội dung có thể kiểm tra. Người dùng có quyền Accept, Modify hoặc Reject.

## 9.2. Time Estimation

AI có nhiệm vụ ước lượng thời gian thực hiện task từ mô tả công việc.

Khi người dùng tạo task, họ có thể yêu cầu AI phân tích mô tả, xác định các bước cần thực hiện và đề xuất thời lượng. AI có thể đề xuất các subtask như tìm tài liệu, nghiên cứu, viết bản nháp và chỉnh sửa.

Việc ước lượng có thể sử dụng ba nhóm dữ liệu.

Nhóm thứ nhất là nội dung người dùng nhập, bao gồm tên task, mô tả, yêu cầu, khối lượng và mức độ phức tạp.

Nhóm thứ hai là lịch sử cá nhân, gồm thời lượng Pomodoro, các subtask đã hoàn thành và chênh lệch giữa estimate với actual duration của những công việc trước.

Nhóm thứ ba là dữ liệu Canvas khi đã được kết nối và người dùng cho phép. Dữ liệu này có thể bao gồm deadline, mô tả bài tập, points possible và assignment group weight nếu có.

AI phải phân biệt thời gian tập trung với thời gian trên timeline. Ví dụ, một task có thể cần 6 giờ tập trung nhưng được phân bổ trong vòng 10 ngày.

Khi người dùng chưa có lịch sử đủ lớn, hệ thống sử dụng ước lượng ban đầu dựa trên mô tả và phải ghi rõ mức độ không chắc chắn. Hệ thống không được giả vờ có dữ liệu cá nhân khi chưa có.

Mỗi kết quả ước lượng phải giải thích các thành phần thời gian, dữ liệu được sử dụng và những giả định chính.

## 9.3. Conflict Detection

Việc phát hiện xung đột thời gian được thực hiện chủ yếu bằng deterministic rule engine thay vì LLM.

Rule engine kiểm tra khoảng thời gian, deadline, assignee, dependency và khoảng bận từ Google Calendar nếu đã được kết nối.

AI có thể giải thích xung đột theo ngôn ngữ tự nhiên và đề xuất các phương án xử lý. Ví dụ, hệ thống có thể đề xuất chuyển một task sang ngày khác hoặc phân công lại cho thành viên khác.

Phrenia không tự động điều chỉnh kế hoạch khi phát hiện xung đột.

## 9.4. Priority Recommendation

AI hỗ trợ đề xuất thứ tự ưu tiên dựa trên deadline, thời lượng còn lại, dependency, mức độ quan trọng do người dùng đặt và dữ liệu học tập từ Canvas khi người dùng cho phép.

Trọng số điểm là một yếu tố hỗ trợ chứ không phải tiêu chí duy nhất. AI cần giải thích tại sao một task được ưu tiên, chẳng hạn vì deadline gần, khối lượng còn lớn hoặc task đó là tiền đề của những công việc khác.

Người dùng có thể đặt priority thủ công và khóa ưu tiên đó để AI không tự đề xuất thay thế.

## 9.5. Branch Planning

AI có thể nhận yêu cầu như: "Tuần tới tôi có hai bài kiểm tra nhưng vẫn phải hoàn thành đồ án. Hãy đề xuất một kế hoạch mới."

AI phân tích những task hiện tại, xác định những phần cần điều chỉnh và tạo một draft branch.

Draft branch có thể chứa thay đổi về thời gian, thời lượng, thứ tự ưu tiên hoặc phân công. AI phải giải thích tác động của từng thay đổi so với main branch.

AI không được tự động merge branch hoặc ghi đè main timeline.

Trong MVP, branch planner chỉ tạo phương án nháp. Người dùng phải duyệt trước khi lưu branch hoặc sử dụng các thay đổi được đề xuất.

## 9.6. Progress Advisor

Progress Advisor có thể được phát triển để phân tích task quá hạn, task thiếu cập nhật, thời lượng thực tế vượt estimate hoặc thành viên có nhiều công việc đang thực hiện.

Tính năng dự báo ngày hoàn thành và nhắc tiến độ tự động chưa thuộc phạm vi chức năng AI bắt buộc của MVP vì cần lịch sử đủ tốt.

Không có evidence không đồng nghĩa với không có tiến độ. AI không được tự kết luận rằng người dùng không làm việc chỉ vì họ chưa cập nhật Phrenia.

## 9.7. Quyền truy cập dữ liệu AI

AI được phép truy cập task title, task description, deadline, estimate, subtask và dữ liệu tiến độ trong phạm vi người dùng cho phép.

Pomodoro history và evidence có thể được dùng để cá nhân hóa ước lượng khi người dùng bật quyền này.

Dữ liệu Canvas chỉ được dùng sau khi kết nối và cấp quyền. Việc sử dụng điểm số hoặc thông tin học tập nhạy cảm phải có lựa chọn riêng.

Google Docs content không được truy cập mặc định. VS Code source code không được gửi lên AI trong MVP. Google Calendar ưu tiên cung cấp khoảng thời gian bận thay vì nội dung sự kiện.

Dữ liệu của một thành viên không được tự động dùng để cá nhân hóa đề xuất cho thành viên khác. Trong môi trường nhóm, AI chỉ có thể tổng hợp những dữ liệu chung mà người dùng có quyền truy cập.

## 9.8. Giải thích và kiểm soát đề xuất

Mỗi đề xuất AI cần trình bày lý do, dữ liệu đã sử dụng, những giả định quan trọng và giới hạn của kết quả.

Người dùng có ba lựa chọn Accept, Modify và Reject. Nếu được chấp nhận, thay đổi mới được áp dụng vào hệ thống và được ghi nhận trong lịch sử.

Phrenia phải lưu loại đề xuất, thời điểm, người yêu cầu và quyết định của người dùng. Việc lưu toàn bộ nội dung đầu vào AI cần tuân thủ chính sách lưu trữ dữ liệu và lựa chọn quyền riêng tư.

Dữ liệu người dùng không được sử dụng để huấn luyện mô hình bên ngoài nếu chưa có sự đồng ý rõ ràng.

## 9.9. Phạm vi AI MVP

AI MVP gồm Time Estimation, Priority Recommendation, giải thích Conflict Detection và tạo draft branch. Progress Advisor nâng cao, dự báo hoàn thành tự động, phân tích source code và tối ưu lịch toàn diện được để sau.

---

# 10. Agile trong Phrenia

## 10.1. Mục tiêu

Phrenia cung cấp những thành phần cần thiết để người dùng áp dụng Agile ở quy mô cá nhân hoặc nhóm nhỏ. Hệ thống không bắt buộc người dùng vận hành đầy đủ Scrum.

Các khái niệm Agile phải được thể hiện bằng những chức năng thực tế trong Timeline và Kanban, thay vì tạo thành một quy trình quản trị riêng biệt.

## 10.2. Backlog

Backlog là danh sách task chưa được đưa vào kế hoạch thực hiện. Người dùng có thể thêm task vào backlog từ Kanban, nhập dữ liệu Canvas hoặc tạo trực tiếp trong project.

Khi một task được chọn để thực hiện, nó được chuyển sang Planned và đưa vào timeline của branch đang hoạt động.

Backlog thuộc cấp project, trong khi việc đưa task vào một phương án thời gian cụ thể thuộc cấp branch.

## 10.3. Sprint

Sprint là khoảng thời gian có mục tiêu rõ ràng, thường dài một hoặc hai tuần trong workflow học tập và đồ án.

Một sprint có tên, mục tiêu, ngày bắt đầu, ngày kết thúc và danh sách task. Sprint được hiển thị như một khoảng đánh dấu trên Timeline.

Sprint không phải branch. Một branch có thể chứa nhiều sprint và một sprint có thể được điều chỉnh khi kế hoạch thay đổi.

Người dùng cá nhân có thể không sử dụng sprint. Đây là chức năng tùy chọn.

## 10.4. User Story

User story là một cách mô tả nhu cầu hoặc kết quả mong muốn của người dùng.

Phrenia cho phép người dùng tạo user story và liên kết các task hoặc subtask với story đó. Tuy nhiên, hệ thống không bắt buộc mọi task phải được viết theo mẫu user story.

## 10.5. Story Points và Time Estimate

Story points biểu diễn độ phức tạp tương đối của task. Time estimate biểu diễn thời lượng dự kiến để thực hiện task.

Hai giá trị phải được lưu riêng. Story points không tự động chuyển thành số giờ.

MVP có thể hỗ trợ thang Fibonacci gồm 1, 2, 3, 5 và 8 points, nhưng đây là lựa chọn tùy chỉnh. Người dùng không sử dụng Agile vẫn có thể chỉ nhập estimate theo giờ.

## 10.6. Sprint Backlog

Sprint backlog là danh sách những task được chọn cho sprint. Những task này phải liên kết với Timeline và có thể được hiển thị trên Kanban.

Khi task được thêm hoặc xóa khỏi sprint, hệ thống ghi nhận thay đổi scope để phục vụ retrospective và burndown.

## 10.7. Daily Update

MVP không yêu cầu họp daily stand-up. Thay vào đó, thành viên có thể cập nhật trạng thái task, subtask và ghi chú tiến độ ngay trong Phrenia.

Nhóm có thể sử dụng những cập nhật này để biết công việc nào đang tiến triển, công việc nào bị chặn và thành viên nào cần hỗ trợ.

## 10.8. Retrospective

Retrospective được tổ chức ở cuối sprint. Nhóm có thể ghi lại những việc đã hoàn thành, những việc chưa hoàn thành và nguyên nhân, cùng với những điều cần cải thiện trong sprint tiếp theo.

Phrenia hỗ trợ bằng cách tổng hợp task, evidence, Pomodoro session, estimate và actual duration.

AI có thể tóm tắt dữ liệu để hỗ trợ thảo luận nhưng không tự đánh giá hiệu suất cá nhân hoặc xếp hạng thành viên.

## 10.9. Burndown

Burndown chart thể hiện khối lượng công việc còn lại theo thời gian.

Nếu người dùng sử dụng story points, burndown dựa trên tổng story points của những task chưa hoàn thành. Nếu không sử dụng story points, biểu đồ có thể sử dụng số lượng task còn lại và phải ghi rõ đây là task-count burndown.

Khi scope thay đổi, biểu đồ phải cập nhật tổng khối lượng tương ứng. Hệ thống không được che giấu task mới thêm hoặc task bị loại khỏi sprint.

## 10.10. Lightweight Agile

Một nhóm nhỏ có thể sử dụng Phrenia theo quy trình lập kế hoạch đầu sprint, thực hiện task qua Kanban, cập nhật tiến độ trong quá trình làm việc và đánh giá kết quả cuối sprint.

Không cần bắt buộc vai trò Scrum Master, Product Owner riêng biệt hoặc daily stand-up. Mục tiêu là cung cấp cấu trúc đủ để nhóm phối hợp và cải thiện kế hoạch, không tạo thêm công việc hành chính.

---

# 11. Yêu cầu giao diện và trải nghiệm

## 11.1. Cấu trúc điều hướng

Giao diện chính của Phrenia gồm Workspace Selector, Project Navigation và khu vực nội dung.

Trong một project, người dùng có thể chuyển giữa Timeline, Kanban, Backlog, Sprints, Activity và Project Settings.

Timeline là màn hình trung tâm và được ưu tiên trong điều hướng.

## 11.2. Timeline View

Timeline View phải thể hiện main branch, các branch, task, deadline và commit. Người dùng có thể chọn branch, tạo branch, xem lịch sử, so sánh và merge.

Task detail được mở bằng panel hoặc dialog, cho phép chỉnh sửa thông tin, xem subtask, evidence và lịch sử.

## 11.3. Kanban View

Kanban View hiển thị các cột trạng thái mặc định. Người dùng có thể kéo thả task, mở task detail, xem deadline và người phụ trách.

Kanban phải có bộ lọc theo assignee, sprint và loại công việc. Với project có nhiều branch, board phải thể hiện rõ branch đang được chọn hoặc phạm vi task đang xem.

## 11.4. Task Detail

Task detail là nơi hiển thị thông tin đầy đủ của task, bao gồm mô tả, thời lượng ước tính, deadline, assignee, trạng thái, subtask, dependency, Pomodoro history và evidence.

Người dùng có thể cập nhật task và xem các thay đổi quan trọng trước đó.

## 11.5. Branch Management

Người dùng có thể tạo branch, đặt tên, viết mô tả, chọn base commit và xem danh sách branch.

Trang branch comparison phải trình bày những thay đổi giữa branch nguồn và branch đích. Những trường bị xung đột phải được đánh dấu rõ ràng và có giao diện lựa chọn giá trị cuối cùng.

## 11.6. AI Interface

AI xuất hiện dưới dạng trợ lý lập kế hoạch, có thể được mở từ task detail hoặc Timeline.

Đề xuất AI phải được phân biệt với dữ liệu đã được xác nhận. Một draft branch không được hiển thị như main branch hoặc một kế hoạch chính thức.

---

# 12. Kiến trúc hệ thống

## 12.1. Kiến trúc tổng quan

Hệ thống gồm Phrenia Web Client, Google Docs Add-on, VS Code Extension, Backend API, Planning Engine, Execution Engine, Integration Layer, AI Service và Database.

Tất cả client giao tiếp với backend thông qua API được xác thực.

Planning Engine chịu trách nhiệm timeline, branch, commit, merge và conflict detection.

Execution Engine chịu trách nhiệm task status, subtask, Pomodoro và evidence.

Integration Layer chịu trách nhiệm OAuth, API clients, dữ liệu ngoại vi và quá trình đồng bộ.

AI Service nhận dữ liệu đã được kiểm tra quyền, phân tích và trả về kết quả đề xuất.

Database lưu dữ liệu nghiệp vụ, lịch sử thay đổi, token đã mã hóa và thông tin đồng bộ.

## 12.2. Định hướng kiến trúc

Đối với quy mô MVP, backend nên được phát triển theo hướng modular monolith. Các domain được tách thành module nhưng có thể triển khai trong một ứng dụng backend thống nhất.

Cách tiếp cận này đơn giản hơn microservices trong giai đoạn đầu, đồng thời vẫn giữ được ranh giới rõ ràng giữa Planning, Execution, Integration, Collaboration và AI.

PostgreSQL là lựa chọn phù hợp cho dữ liệu quan hệ, lịch sử commit và các truy vấn theo thời gian. Background job worker được sử dụng cho đồng bộ dịch vụ bên ngoài và những tác vụ không cần xử lý ngay trong request.

Cơ chế realtime có thể sử dụng polling hoặc WebSocket tùy nhu cầu thực tế. MVP không yêu cầu hệ thống event streaming hoặc distributed infrastructure phức tạp.

## 12.3. Versioning và tính nhất quán

Commit phải bất biến. Branch có con trỏ head commit. Việc cập nhật head commit cần được thực hiện trong transaction để tránh mất thay đổi khi nhiều người cùng thao tác.

Merge phải kiểm tra base commit và head commit của hai branch. Khi có xung đột, dữ liệu chưa được áp dụng vào branch đích cho đến khi người dùng giải quyết.

Task identity, execution state và evidence không được nhân bản khi tạo branch hoặc merge.

## 12.4. API

Backend cần cung cấp các nhóm API cho authentication, workspace, project, task, subtask, timeline, branch, commit, merge, sprint, Pomodoro, evidence và integration.

API phải kiểm tra quyền truy cập ở cấp workspace và project. Một người dùng không được truy cập task hoặc evidence chỉ bằng cách thay đổi ID trong request.

Các endpoint quan trọng phải có khả năng xử lý request lặp lại an toàn, đặc biệt đối với thao tác tạo task từ Canvas và lưu Pomodoro.

---

# 13. Bảo mật và quyền riêng tư

## 13.1. Authentication

Người dùng đăng nhập bằng tài khoản Phrenia. Google OAuth có thể được sử dụng để hỗ trợ đăng nhập và kết nối những dịch vụ Google.

Canvas phải sử dụng cơ chế xác thực riêng của Canvas. Phrenia không yêu cầu người dùng cung cấp mật khẩu Canvas.

## 13.2. Token Management

Access token và refresh token của các dịch vụ bên ngoài phải được mã hóa khi lưu trữ.

Token chỉ được sử dụng trên backend hoặc trong thành phần thực sự cần quyền truy cập. Không đưa token vào log, URL, error message hoặc repository.

Người dùng có thể ngắt kết nối bất kỳ integration nào. Khi ngắt kết nối, Phrenia ngừng sử dụng token và thực hiện quy trình xóa hoặc vô hiệu hóa credential theo chính sách lưu trữ.

## 13.3. Data Minimization

Phrenia chỉ thu thập dữ liệu cần thiết cho chức năng được bật.

Google Docs không được đọc toàn bộ nội dung theo mặc định. VS Code không được thu thập source code. Google Calendar chỉ cần thông tin khoảng bận trong MVP. Canvas chỉ đồng bộ metadata cần thiết cho việc quản lý bài tập.

## 13.4. AI Privacy

Người dùng phải được thông báo những dữ liệu nào có thể được gửi tới AI service.

Những dữ liệu cá nhân không cần thiết phải được loại bỏ trước khi gửi. Việc sử dụng dữ liệu để cải thiện mô hình hoặc huấn luyện cần có sự đồng ý riêng.

## 13.5. Audit History

Những thay đổi quan trọng như chỉnh sửa task, merge branch, thay đổi quyền thành viên, kết nối hoặc ngắt kết nối integration phải có lịch sử.

Lịch sử giúp nhóm xác định người thực hiện thay đổi, thời điểm và nội dung thay đổi.

---

# 14. Yêu cầu phi chức năng

## 14.1. Reliability

Một lần lưu task, subtask, Pomodoro hoặc merge thành công phải được lưu bền vững. Nếu request thất bại, hệ thống phải thông báo rõ và không hiển thị thành công giả.

Các thao tác merge cần có transaction để đảm bảo dữ liệu không bị áp dụng một phần.

## 14.2. Performance

Timeline và Kanban phải hiển thị dữ liệu project mà không cần tải toàn bộ lịch sử commit. Lịch sử và dữ liệu tích hợp cần được phân trang.

Các thao tác đọc dữ liệu thông thường không được phụ thuộc vào AI service hoặc API bên ngoài.

## 14.3. Timezone

Hệ thống lưu thời điểm thực tế theo UTC và lưu timezone của người dùng hoặc project khi cần.

Các deadline chỉ có ngày phải được phân biệt với deadline có giờ cụ thể. Giao diện phải hiển thị ngày theo timezone của người dùng.

## 14.4. Accessibility

Những chức năng quan trọng như thay đổi trạng thái, chọn branch, mở task và merge không được chỉ có thao tác kéo thả. Người dùng phải có thể sử dụng menu hoặc command thay thế.

Giao diện cần có độ tương phản và trạng thái focus phù hợp, đặc biệt với những cảnh báo xung đột và trạng thái dữ liệu.

## 14.5. Maintainability

Các module phải có ranh giới rõ ràng và có thể kiểm thử độc lập. Planning Engine cần có test riêng cho branch, commit, merge và conflict resolution.

Integration Layer cần có test cho xác thực, pagination, retry và đồng bộ lặp lại.

---

# 15. Yêu cầu chức năng và điều kiện nghiệm thu

## 15.1. Planning

Người dùng có thể tạo project và main timeline. Người dùng có thể thêm task, đặt deadline, estimate và planned time window.

Người dùng có thể tạo branch từ một commit, thay đổi task trên branch mà không ảnh hưởng main branch và xem được lịch sử commit.

**Điều kiện nghiệm thu:** Một project có thể có ít nhất hai phương án kế hoạch độc lập. Thay đổi trên branch không làm thay đổi trạng thái kế hoạch của main branch trước khi merge.

## 15.2. Merge

Người dùng có thể merge branch không có xung đột, xem danh sách thay đổi và giải quyết những trường bị xung đột.

**Điều kiện nghiệm thu:** Khi hai branch cùng chỉnh sửa một trường của cùng task, hệ thống nhận diện conflict và yêu cầu người dùng quyết định. Merge thành công tạo merge commit và bảo toàn lịch sử của cả hai branch.

## 15.3. Execution

Người dùng có thể tạo task, subtask, cập nhật trạng thái, bắt đầu Pomodoro và thêm evidence.

**Điều kiện nghiệm thu:** Trạng thái thực tế và evidence tồn tại độc lập với branch. Việc xem lại một commit cũ không làm mất Pomodoro hoặc đánh dấu task đã hoàn thành thành chưa hoàn thành.

## 15.4. Collaboration

Owner có thể mời thành viên vào workspace. Editor có thể cập nhật dữ liệu theo quyền. Viewer chỉ có quyền xem.

**Điều kiện nghiệm thu:** Ít nhất ba người dùng có thể tham gia cùng một project, cập nhật task và nhìn thấy thay đổi. Thay đổi đồng thời không được âm thầm ghi đè dữ liệu của thành viên khác.

## 15.5. Integrations

Google Docs, VS Code và Canvas phải hoạt động với tài khoản hoặc môi trường thật.

**Điều kiện nghiệm thu:** Một task có thể được cập nhật từ Google Docs Add-on hoặc VS Code Extension và thay đổi được phản ánh trên Phrenia. Canvas có thể nhập assignment và quiz từ một instance được cấp quyền mà không tạo dữ liệu trùng lặp.

Google Calendar là tiêu chí nghiệm thu tùy chọn nếu tính năng được bật trong MVP.

## 15.6. AI

AI có thể ước lượng task, gợi ý ưu tiên, giải thích xung đột và tạo draft branch.

**Điều kiện nghiệm thu:** Mỗi kết quả phải có phần giải thích. Người dùng có thể chỉnh sửa hoặc từ chối. Không có đề xuất AI nào tự ý thay đổi main timeline.

## 15.7. Agile

Người dùng có thể tạo backlog, sprint, liên kết task, lưu story points tùy chọn và xem burndown.

**Điều kiện nghiệm thu:** Một nhóm có thể tạo sprint, đưa task vào sprint, cập nhật trạng thái qua Kanban và xem kết quả sprint. Scope change phải được phản ánh trong dữ liệu burndown.

---

# 16. Lộ trình phát triển dự án

## 16.1. Nguyên tắc triển khai

Phrenia nên được phát triển theo từng lát chức năng có thể sử dụng và kiểm thử được. Không nên xây dựng toàn bộ backend trước rồi mới bắt đầu giao diện, cũng không nên làm tất cả tích hợp bên ngoài sau khi sản phẩm đã hoàn thiện.

Một số rủi ro lớn nhất nằm ở mô hình Branch–Commit–Merge và quyền truy cập Canvas. Hai vấn đề này cần được kiểm chứng sớm.

Lộ trình dưới đây sử dụng các milestone phụ thuộc nhau. Mỗi milestone có sản phẩm bàn giao và điều kiện hoàn thành. Thời lượng thực tế sẽ được xác định sau khi chốt số lượng thành viên phát triển và công nghệ.

## 16.2. Milestone 0 — Product Validation và Technical Discovery

Trước khi xây dựng sản phẩm chính thức, cần kiểm chứng những giả định có rủi ro cao.

Đội phát triển cần tạo prototype giao diện Timeline có main branch, ít nhất hai branch và một tình huống merge. Prototype phải đủ để kiểm tra liệu người dùng có hiểu sự khác nhau giữa main branch và branch hay không.

Song song, cần thực hiện các thử nghiệm kết nối thực tế. Google Docs Add-on phải thử lấy metadata của tài liệu hiện tại sau khi người dùng cấp quyền. VS Code Extension phải thử xác thực với backend và hiển thị task. Canvas phải thử kết nối một instance thật và lấy danh sách courses, assignments và quizzes. Google Calendar cần được kiểm chứng bằng FreeBusy API nếu tính năng này được dự kiến đưa vào MVP.

Đây là milestone có tính quyết định. Nếu không có quyền truy cập Canvas thực tế, đội phát triển cần làm rõ nguyên nhân và phương án triển khai trước khi cam kết tính năng Canvas cho người dùng.

**Sản phẩm bàn giao:** Product prototype, sơ đồ domain model sơ bộ, các integration proof-of-concept và danh sách rủi ro kỹ thuật.

**Điều kiện hoàn thành:** Mô hình branch được người dùng mục tiêu hiểu ở mức cơ bản và các tích hợp bắt buộc có ít nhất một con đường kết nối thực tế đã được kiểm chứng.

## 16.3. Milestone 1 — Core Backend và Data Model

Sau khi xác nhận mô hình, đội backend xây dựng authentication, workspace, project, member và database schema.

Tiếp theo là các module Task, Subtask, Timeline, Branch và Commit. Commit phải ghi nhận được thay đổi kế hoạch và có khả năng khôi phục trạng thái tại một thời điểm trước đó.

Milestone này tập trung vào tính đúng đắn của dữ liệu, chưa cần có giao diện hoàn chỉnh.

**Sản phẩm bàn giao:** Backend API nền tảng, database schema, domain services và automated tests cho các thao tác dữ liệu chính.

**Điều kiện hoàn thành:** Người dùng có thể tạo project, tạo task, tạo main branch, tạo branch mới và tái dựng trạng thái kế hoạch từ commit.

## 16.4. Milestone 2 — Planning Engine

Planning Engine là phần kỹ thuật quan trọng nhất của Phrenia.

Đội phát triển triển khai three-way merge, merge commit, conflict detection và conflict resolution. Các trường hợp cần kiểm thử bao gồm sửa cùng trường, sửa khác trường, xóa và sửa, task được thêm mới ở hai branch và những thay đổi đồng thời.

Tiếp đó xây dựng kiểm tra scheduling conflict dựa trên khoảng thời gian, assignee và dependency.

Giao diện Timeline được kết nối với backend để người dùng thực sự thao tác với branch và commit.

**Sản phẩm bàn giao:** Timeline có thể sử dụng, Branch Management, Commit History, Branch Comparison và Merge UI.

**Điều kiện hoàn thành:** Người dùng có thể tạo hai phương án kế hoạch, so sánh chúng và merge mà không làm mất dữ liệu hoặc lịch sử.

Đây là milestone không nên bỏ qua hoặc rút gọn quá mức vì những module phía sau phụ thuộc trực tiếp vào nó.

## 16.5. Milestone 3 — Task Execution và Collaboration

Sau khi planning engine hoạt động ổn định, triển khai Kanban, task detail, subtask, Pomodoro và Progress Evidence.

Pomodoro cần có cơ chế ghi nhận phiên thật ở backend. Subtask completion và progress note phải được lưu như những hoạt động thực tế.

Tiếp theo triển khai workspace invitation, role permissions, assignee và optimistic concurrency để nhiều thành viên có thể cùng sử dụng project.

**Sản phẩm bàn giao:** Kanban Board, Task Detail, Subtask Manager, Pomodoro Timer, Evidence History và Group Workspace.

**Điều kiện hoàn thành:** Một nhóm nhỏ có thể cùng quản lý một project, thực hiện công việc và lưu lại tiến độ thực tế.

## 16.6. Milestone 4 — External Integrations

Các tích hợp được triển khai theo từng vertical slice, nghĩa là mỗi integration phải hoàn thành cả phần xác thực, backend, giao diện và kiểm thử với tài khoản thật.

Google Docs Add-on được xây dựng để người dùng liên kết tài liệu và cập nhật task. VS Code Extension được xây dựng để người dùng quản lý task, Pomodoro và evidence trong môi trường lập trình.

Canvas Integration phải hoàn thiện OAuth hoặc phương thức token được phê duyệt, nhập courses, assignments và quizzes, xử lý pagination, đồng bộ lặp lại và cập nhật thay đổi từ nguồn.

Google Calendar có thể được triển khai như một phần bổ sung, tập trung vào FreeBusy và cảnh báo xung đột.

**Sản phẩm bàn giao:** Google Docs Add-on, VS Code Extension, Canvas Connector và Google Calendar Connector nếu được bật.

**Điều kiện hoàn thành:** Những luồng tích hợp bắt buộc hoạt động trên tài khoản hoặc instance thật, không sử dụng dữ liệu mock. Có thể kiểm tra kết nối, thu hồi quyền và xử lý lỗi xác thực.

## 16.7. Milestone 5 — AI và Agile Features

Sau khi có dữ liệu task và execution, triển khai AI estimation, priority advisor, conflict explanation và branch draft.

Đội phát triển phải kiểm thử AI với trường hợp có lịch sử dữ liệu và trường hợp người dùng hoàn toàn mới. Những trường hợp thiếu dữ liệu phải được thể hiện rõ trong kết quả.

Agile features gồm backlog, sprint, story points tùy chọn, retrospective và burndown chart.

**Sản phẩm bàn giao:** AI Planning Assistant và Agile Planning Module.

**Điều kiện hoàn thành:** Người dùng có thể nhận đề xuất, xem lý do, chỉnh sửa hoặc từ chối. Sprint và burndown phản ánh đúng task và scope change.

## 16.8. Milestone 6 — Integration Testing và Pilot Release

Trước khi phát hành MVP, đội phát triển thực hiện kiểm thử end-to-end toàn bộ vòng lặp planning, execution, evidence và replanning.

Các kịch bản bắt buộc bao gồm việc tạo branch trong khi task đang thực hiện, merge hai branch có xung đột, hoàn thành task rồi quay lại branch cũ, đồng bộ Canvas nhiều lần, token hết hạn, mất kết nối mạng và hai thành viên cùng sửa một task.

Nhóm pilot nên bao gồm một người dùng cá nhân và ít nhất một nhóm nhỏ. Người dùng phải thực hiện một project thật với task, deadline và workflow thực tế.

Các phản hồi cần được thu thập tập trung vào khả năng hiểu mô hình branch, độ hữu ích của timeline, sự thuận tiện của integrations và mức độ tin tưởng vào dữ liệu tiến độ.

**Sản phẩm bàn giao:** Bản MVP có thể triển khai, tài liệu sử dụng cơ bản, hướng dẫn tích hợp và danh sách lỗi còn tồn tại.

**Điều kiện hoàn thành:** Các luồng cốt lõi không có lỗi nghiêm trọng, dữ liệu không bị mất khi merge hoặc đồng bộ và người dùng pilot có thể hoàn thành một project thực tế bằng Phrenia.

## 16.9. Thứ tự ưu tiên khi nguồn lực hạn chế

Nếu số lượng người phát triển ít, cần ưu tiên đúng các thành phần tạo nên sản phẩm thay vì cố gắng làm mọi tính năng ở mức hoàn thiện cao.

Branch–Commit–Merge phải được ưu tiên cao nhất vì đây là nền tảng khác biệt của Phrenia. Task, Kanban, Subtask và Pomodoro là lớp execution cần thiết để chứng minh sản phẩm có ích trong thực tế.

Google Docs, VS Code và Canvas được phát triển theo mức tích hợp tối thiểu đã định nghĩa, không mở rộng thành những ứng dụng độc lập. Google Calendar có thể được triển khai sau các tích hợp bắt buộc vì nó là tính năng tùy chọn.

AI chỉ nên được đưa vào sau khi dữ liệu nền tảng hoạt động ổn định. Một AI có giao diện đẹp nhưng dựa trên dữ liệu không đáng tin cậy sẽ không mang lại giá trị thực.

---

# 17. Rủi ro và biện pháp kiểm soát

## 17.1. Độ phức tạp của Branching

Việc áp dụng mô hình Git vào quản lý thời gian có thể khiến người dùng không quen Git cảm thấy khó hiểu.

Biện pháp kiểm soát là giữ mô hình kỹ thuật nhất quán nhưng sử dụng giao diện dễ hiểu. Người dùng không cần biết parent commit hoặc changeset để tạo branch. Những chi tiết đó chỉ xuất hiện khi cần xem lịch sử hoặc giải quyết xung đột.

## 17.2. Timeline trở nên quá phức tạp

Nếu một project có nhiều branch, việc hiển thị tất cả cùng lúc sẽ làm giao diện khó sử dụng.

MVP cần giới hạn số branch hiển thị đồng thời, cho phép lọc, thu gọn và chọn branch cần so sánh. Người dùng không cần nhìn thấy toàn bộ graph ở mọi thời điểm.

## 17.3. Tích hợp phụ thuộc hệ thống bên ngoài

Google Workspace, VS Code và Canvas có quy trình cấp quyền, giới hạn API và chính sách riêng.

Biện pháp kiểm soát là phát triển adapter riêng cho từng dịch vụ, xử lý lỗi độc lập và không để một integration lỗi làm ảnh hưởng toàn bộ Phrenia.

Đối với Canvas, tính khả dụng phải được kiểm chứng theo từng instance trường học.

## 17.4. AI ước lượng thiếu chính xác

AI có thể tạo ra thời lượng không phù hợp với năng lực hoặc hoàn cảnh của người dùng.

Biện pháp kiểm soát là hiển thị khoảng ước lượng, ghi rõ nguồn dữ liệu và cho phép người dùng chỉnh sửa. AI không được tự áp dụng kế hoạch chỉ từ một kết quả dự đoán.

## 17.5. Người dùng không cập nhật tiến độ

Việc không có dữ liệu mới có thể khiến hệ thống đánh giá sai tiến độ.

Biện pháp kiểm soát là tận dụng các integration để người dùng cập nhật từ môi trường làm việc. Đồng thời, AI phải phân biệt dữ liệu không có với dữ liệu chứng minh rằng công việc chưa được thực hiện.

## 17.6. Phạm vi sản phẩm mở rộng quá nhanh

Phrenia có thể dễ dàng mở rộng thành một nền tảng project management hoàn chỉnh, khiến MVP mất trọng tâm.

Biện pháp kiểm soát là giữ mọi tính năng mới phải phục vụ một trong bốn thành phần cốt lõi: planning, execution, evidence hoặc replanning.

---

# 18. Tiêu chí hoàn thành MVP

MVP được xem là đạt mục tiêu khi người dùng cá nhân có thể tạo một project, lập timeline, tạo các phương án kế hoạch, thực hiện công việc và lưu bằng chứng tiến độ.

Một nhóm nhỏ có thể cùng quản lý project, phân công task, cập nhật Kanban, tạo branch để thử phương án khác và merge khi thống nhất.

Người dùng có thể cập nhật task từ Google Docs hoặc VS Code, đồng thời nhập bài tập và quiz từ một Canvas instance thực tế được cấp quyền.

AI có thể hỗ trợ ước lượng, ưu tiên và đề xuất phương án kế hoạch mà không tự ý thay đổi dữ liệu chính thức.

Hệ thống phải bảo toàn lịch sử commit, trạng thái thực tế, Pomodoro và evidence khi branch được tạo, thay đổi hoặc merge.

Cuối cùng, người dùng phải có thể hoàn thành một vòng lặp thực tế:

**Tạo kế hoạch → Thực hiện công việc → Ghi nhận tiến độ → Đánh giá sai lệch → Điều chỉnh hoặc phân nhánh kế hoạch → Merge phương án mới.**

Đây là tiêu chí quan trọng hơn số lượng tính năng mà MVP sở hữu.

---

# 19. Hướng phát triển sau MVP

Sau khi MVP được kiểm chứng, Phrenia có thể phát triển thêm những tính năng nâng cao cho planning engine, chẳng hạn như so sánh nhiều phương án kế hoạch, dependency graph, tự động đề xuất phân bổ thời gian và dự đoán nguy cơ trễ deadline.

AI có thể được mở rộng thành Progress Advisor, sử dụng lịch sử cá nhân để phát hiện những mẫu sai lệch giữa estimate và actual duration. Tuy nhiên, mọi phân tích cần dựa trên dữ liệu đủ tin cậy và có thể giải thích.

Các integration có thể được mở rộng sang đồng bộ Google Calendar hai chiều, liên kết Git workflow sâu hơn, hỗ trợ thêm những LMS khác hoặc phân tích tài liệu có sự đồng ý của người dùng.

Agile có thể được bổ sung velocity tracking, nhiều loại burndown, sprint comparison và retrospective nâng cao.

Mặt khác, Phrenia có thể phát triển thêm trải nghiệm mobile hoặc desktop nếu nhu cầu sử dụng thực tế cho thấy việc cập nhật tiến độ cần được thực hiện thường xuyên ngoài trình duyệt và môi trường lập trình.

Những hướng mở rộng này không được xem là điều kiện cần để hoàn thành MVP.

---

# 20. Kết luận

Phrenia được xây dựng xung quanh một ý tưởng cốt lõi: kế hoạch không phải một cấu trúc bất biến. Người dùng cần có khả năng thử nghiệm những phương án khác nhau, điều chỉnh khi hoàn cảnh thay đổi và hợp nhất những thay đổi phù hợp vào kế hoạch hiện tại.

Mô hình Branch–Commit–Merge tạo nên nền tảng cho khả năng đó. Timeline cung cấp cách nhìn tổng thể về thời gian, Kanban quản lý trạng thái công việc, Subtask chia nhỏ nhiệm vụ, Pomodoro và Evidence ghi nhận hoạt động thực tế, còn những integrations giúp cập nhật tiến độ ngay trong môi trường làm việc.

AI được sử dụng để hỗ trợ ra quyết định và giúp người dùng lập kế hoạch dựa trên dữ liệu. Agile cung cấp một cấu trúc tùy chọn để tổ chức công việc và cải thiện cách cộng tác.

Phrenia không hướng tới việc tự động quyết định mọi thứ thay người dùng. Thay vào đó, sản phẩm cung cấp một môi trường để người dùng hiểu kế hoạch hiện tại, thử nghiệm những khả năng khác và đưa ra quyết định dựa trên dữ liệu thực tế.

**Định hướng sản phẩm cuối cùng: Phrenia là một hệ thống quản lý tiến độ có khả năng phân nhánh kế hoạch, ghi nhận thực thi và liên tục tái lập kế hoạch dựa trên những thay đổi của thực tế.**